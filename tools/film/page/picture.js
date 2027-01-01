import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { DEVELOP, EXPOSE, PASS_THROUGH } from './pictureShaders.js';

// The usual finish. A shot can change any of it.
const FINISH = {
  exposure: 1.12,
  vignette: 0.38,
  grain: 0.035,
  saturation: 1.02,
  shadowLift: 0.05,
  // The white balance: how much of red, green and blue.
  tint: [1, 1, 1],
  bloom: { strength: 0.16, radius: 0.55, threshold: 1.1 }
};

function createPass(fragmentShader, uniforms, options = {}) {
  const values = Object.fromEntries(
    Object.entries(uniforms).map(([name, value]) => [name, { value }])
  );
  return new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: PASS_THROUGH,
      fragmentShader,
      uniforms: values,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      ...options
    })
  );
}

// Makes one picture of the film out of many looks at the street, added up in linear light. That gives motion blur and
// soft edges, and with the lens moved a little for each look a soft background. `effects` is a scene with what is only
// in the film, which gets the depth of the street through its `setDepth`.
export function createPicture(renderer, effects) {
  const { width, height } = renderer.domElement;
  const target = (type, options) =>
    new THREE.WebGLRenderTarget(width, height, { type, ...options });
  const street = target(THREE.HalfFloatType, {
    depthTexture: new THREE.DepthTexture(width, height, THREE.FloatType)
  });
  const layer = target(THREE.HalfFloatType, { depthBuffer: false });
  const sum = target(THREE.FloatType, { depthBuffer: false });
  const copy = target(THREE.HalfFloatType, { depthBuffer: false });
  const draw = renderer.render.bind(renderer);
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0, 0, 0);
  const expose = createPass(
    EXPOSE,
    { street: street.texture, effects: layer.texture, share: 1 },
    {
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor
    }
  );
  const numbers = { ...FINISH };
  delete numbers.bloom;
  const develop = createPass(DEVELOP, {
    light: copy.texture,
    seed: 0,
    words: null,
    hasWords: 0,
    ...numbers
  });
  const carryOver = createPass(EXPOSE, { street: sum.texture, effects: null, share: 1 });
  const clearColour = new THREE.Color();
  effects.setDepth(street.depthTexture, { width, height });

  // Runs `work` with an empty `into`, and leaves the renderer as it was.
  function drawInto(into, work, isEmpty = true) {
    const { autoClear } = renderer;
    renderer.getClearColor(clearColour);
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(into);
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    if (isEmpty) renderer.clear();
    work();
    renderer.setClearColor(clearColour, alpha);
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(null);
  }

  // Forgets the last picture.
  const begin = () => drawInto(sum, () => {});

  // Adds one look, which is this `share` of the picture.
  function add(scene, camera, share) {
    renderer.setRenderTarget(street);
    draw(scene, camera);
    drawInto(layer, () => draw(effects.scene, camera));
    expose.material.uniforms.share.value = share;
    drawInto(sum, () => expose.render(renderer), false);
  }

  // Puts the finished picture on the page. `number` is that of the picture, for its grain, and `words` a picture of
  // overlay.js to lay over it, or null.
  function finish(number, look = {}, words = null) {
    const { bloom: glow, ...values } = { ...FINISH, ...look };
    Object.assign(bloom, glow);
    drawInto(copy, () => carryOver.render(renderer));
    bloom.render(renderer, null, copy, 0, false);
    const { uniforms } = develop.material;
    for (const [name, value] of Object.entries(values))
      uniforms[name].value = Array.isArray(value) ? [...value] : value;
    uniforms.words.value = words;
    uniforms.hasWords.value = words ? 1 : 0;
    uniforms.seed.value = (number * 7.13) % 97;
    renderer.setRenderTarget(null);
    develop.render(renderer);
  }

  return { begin, add, finish };
}
