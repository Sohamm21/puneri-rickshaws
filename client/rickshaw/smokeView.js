import * as THREE from 'three';
import { EXHAUST } from '../../shared/config.js';
import { createRandom } from '../../shared/random.js';
import { createCanvasTexture } from '../canvasTexture.js';
import { nightfall } from '../world/nightfall.js';

const TEXTURE_SIZE = 128;
const TEXTURE_SEED = 21;
const WISPS = 46;
const SMOKE_COLOUR = 0xa39f98;

const VERTEX_SHADER = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 place;
attribute vec3 look;
varying vec2 vUv;
varying float vOpacity;
varying float vShade;
void main() {
  vUv = uv;
  vShade = look.z;
  // Always faces the camera, turned by its own angle so no two puffs look alike.
  float c = cos(look.y);
  float s = sin(look.y);
  vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.0);
  // Fades out near the camera, so it never covers the screen.
  vOpacity = look.x * smoothstep(1.5, 4.0, -mvPosition.z);
  mvPosition.xy += mat2(c, s, -s, c) * position.xy * place.w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const FRAGMENT_SHADER = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D map;
uniform vec3 colour;
uniform float nightfall;
varying vec2 vUv;
varying float vOpacity;
varying float vShade;
void main() {
  // Nothing lights the smoke here, so it has to get darker by itself.
  gl_FragColor = vec4(colour * vShade * mix(1.0, 0.2, nightfall), texture2D(map, vUv).a * vOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// Wispy cloud made of many faint blots, thinner towards the edge.
function createPuffTexture() {
  const random = createRandom(TEXTURE_SEED);
  return createCanvasTexture(TEXTURE_SIZE, TEXTURE_SIZE, (context) => {
    for (let wisp = 0; wisp < WISPS; wisp++) {
      const angle = random() * Math.PI * 2;
      const away = random() * 0.32;
      const radius = (0.06 + random() * (0.17 - away * 0.25)) * TEXTURE_SIZE;
      const x = (0.5 + Math.cos(angle) * away) * TEXTURE_SIZE;
      const y = (0.5 + Math.sin(angle) * away) * TEXTURE_SIZE;
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(255,255,255,${0.1 + random() * 0.22})`);
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    }
  });
}

// Draws the puffs of exhaustSmoke.js in one draw call.
export function createSmokeView(puffs) {
  const plane = new THREE.PlaneGeometry();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('uv', plane.attributes.uv);
  const createAttribute = (size) =>
    new THREE.InstancedBufferAttribute(
      new Float32Array(EXHAUST.maxPuffs * size),
      size
    ).setUsage(THREE.DynamicDrawUsage);
  const places = createAttribute(4);
  const looks = createAttribute(3);
  geometry.setAttribute('place', places);
  geometry.setAttribute('look', looks);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { map: { value: null }, colour: { value: new THREE.Color(SMOKE_COLOUR) } }
    ]),
    transparent: true,
    depthWrite: false,
    fog: true
  });
  material.uniforms.map.value = createPuffTexture();
  material.uniforms.nightfall = nightfall;
  const mesh = new THREE.Mesh(geometry, material);
  // The puffs move, so a fixed bounding box would hide them.
  mesh.frustumCulled = false;

  function update() {
    puffs.forEach(({ x, y, z, size, opacity, turn, shade }, i) => {
      places.setXYZW(i, x, y, z, size);
      looks.setXYZ(i, opacity, turn, shade);
    });
    geometry.instanceCount = puffs.length;
    mesh.visible = puffs.length > 0;
    places.needsUpdate = true;
    looks.needsUpdate = true;
  }

  update();
  return { mesh, update };
}
