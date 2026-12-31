import * as THREE from 'three';

// Pixels along each side of a face, and how many sizes there are down to a single pixel.
const SIZE = 128;
const SIZES = Math.log2(SIZE) + 1;
// The size that rough surfaces see. Smaller ones look the same.
const ROUGHEST = 5;
// The smallest roughness that three.js can look up.
const LEAST_ROUGHNESS = 0.02;

// Shader code for the size that belongs to a roughness. The picture blurs quickly at first, when a surface is no longer
// a mirror, so that each size is about as sharp as it has to be.
export const CHOOSE_SIZE = `(${ROUGHEST.toFixed(1)} * roughness * (2.0 - roughness))`;

// The roughness that a size is for, the other way round.
export function getRoughness(size) {
  return 1 - Math.sqrt(1 - Math.min(size / ROUGHEST, 1));
}

const VERTEX = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Where each pixel of a face looks, as OpenGL lays them out: right, left, up, down, and the two along z.
const FRAGMENT = /* glsl */ `
uniform sampler2D envMap;
uniform int face;
uniform float pixels;
uniform float turn;
uniform float roughness;
#include <cube_uv_reflection_fragment>

void main() {
  vec2 spot = gl_FragCoord.xy / pixels * 2.0 - 1.0;
  vec3 way = face == 0 ? vec3(1.0, -spot.y, -spot.x)
    : face == 1 ? vec3(-1.0, -spot.y, spot.x)
    : face == 2 ? vec3(spot.x, 1.0, spot.y)
    : face == 3 ? vec3(spot.x, -1.0, -spot.y)
    : face == 4 ? vec3(spot.x, -spot.y, 1.0)
    : vec3(-spot.x, -spot.y, -1.0);
  // The same turn as three.js makes with scene.environmentRotation.
  way.xz = vec2(way.x * cos(turn) - way.z * sin(turn), way.x * sin(turn) + way.z * cos(turn));
  gl_FragColor = vec4(textureCubeUV(envMap, normalize(way), roughness).rgb, 1.0);
}
`;

// What cube_uv_reflection_fragment wants to know about a picture of PMREMGenerator, as three.js works it out itself.
function describeLayout(height) {
  const largest = Math.log2(height) - 2;
  return {
    ENVMAP_TYPE_CUBE_UV: '',
    CUBEUV_TEXEL_WIDTH: 1 / (3 * Math.max(2 ** largest, 7 * 16)),
    CUBEUV_TEXEL_HEIGHT: 1 / height,
    CUBEUV_MAX_MIP: largest.toFixed(1)
  };
}

// An empty cube with all its sizes. It is not marked as a cube of reflections, because three.js would turn it back into
// what it was made from. See simpleReflections.js.
function createTarget() {
  const target = new THREE.WebGLCubeRenderTarget(SIZE, {
    mapping: THREE.UVMapping,
    type: THREE.HalfFloatType,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: false,
    depthBuffer: false
  });
  // Tells three.js how many sizes to make room for.
  target.texture.mipmaps = Array.from({ length: SIZES }, () => ({}));
  return target;
}

// Draws the surroundings from a picture of PMREMGenerator, turned by `turn`, into a cube that takes a single look
// for each pixel. Its smaller sizes are for rougher surfaces, blurred exactly as in the picture. It can be disposed of.
export function drawReflectionCube(renderer, picture, turn) {
  const uniforms = {
    envMap: { value: picture },
    face: { value: 0 },
    pixels: { value: SIZE },
    turn: { value: turn },
    roughness: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    defines: describeLayout(picture.image.height),
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sheet.frustumCulled = false;
  const scene = new THREE.Scene().add(sheet);
  const camera = new THREE.Camera();
  const target = createTarget();
  const before = renderer.getRenderTarget();
  for (let size = 0; size < SIZES; size++) {
    uniforms.pixels.value = SIZE >> size;
    uniforms.roughness.value = Math.max(getRoughness(size), LEAST_ROUGHNESS);
    target.viewport.set(0, 0, SIZE >> size, SIZE >> size);
    for (let face = 0; face < 6; face++) {
      uniforms.face.value = face;
      renderer.setRenderTarget(target, face, size);
      renderer.render(scene, camera);
    }
  }
  renderer.setRenderTarget(before);
  sheet.geometry.dispose();
  material.dispose();
  return target;
}
