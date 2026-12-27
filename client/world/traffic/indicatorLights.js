import * as THREE from 'three';
import { getPlacementMatrix } from '../../geometry.js';

const COLOUR = 0xff9a1f;
const GLOW_SIZE = 0.8;
// Metres the glow is drawn nearer than it is, so the bodywork behind the lamp does not cut it.
const NEARER = 0.15;
const TEXTURE_SIZE = 32;
// Seconds for one blink, and the share of it that the lamp is lit.
const BLINK_TIME = 0.72;
const LIT_SHARE = 0.55;

// White dot with a soft glow around it.
function createGlowTexture() {
  const pixels = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4).fill(255);
  for (let i = 0; i < TEXTURE_SIZE * TEXTURE_SIZE; i++) {
    const x = ((i % TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const y = (Math.floor(i / TEXTURE_SIZE) + 0.5) / TEXTURE_SIZE - 0.5;
    const away = Math.min(1, Math.hypot(x, y) * 2);
    const glow = away < 0.32 ? 1 : 0.6 * (1 - (away - 0.32) / 0.68) ** 2;
    pixels[i * 4 + 3] = Math.round(glow * 255);
  }
  const texture = new THREE.DataTexture(pixels, TEXTURE_SIZE, TEXTURE_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Whether the lamp of a vehicle is lit at this point of its blinking. Each one keeps its own time.
export function isLit(time, { look }) {
  return (time / BLINK_TIME + look) % 1 < LIT_SHARE;
}

// Keeps the glow in the same spot on the screen, but in front of the lamp it belongs to.
function drawNearer(shader) {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    /* glsl */ `
#include <project_vertex>
float shareLeft = 1.0 - min(0.5, ${NEARER} / length(mvPosition.xyz));
vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * shareLeft, 1.0);
gl_Position.z = nearer.z / nearer.w * gl_Position.w;
`
  );
}

// The blinking indicators of up to `count` vehicles, in one draw call.
export function createIndicatorLights(count) {
  // One lamp at the front and one at the back.
  const places = new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3);
  places.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry().setAttribute('position', places);
  const material = new THREE.PointsMaterial({
    color: COLOUR,
    size: GLOW_SIZE,
    map: createGlowTexture(),
    transparent: true,
    depthWrite: false,
    toneMapped: false
  });
  material.onBeforeCompile = drawNearer;
  const points = new THREE.Points(geometry, material);
  // The vehicles move, so a fixed bounding box would hide the lamps.
  points.frustumCulled = false;
  const lamp = new THREE.Vector3();
  let time = 0;

  // `signalling` lists the vehicles that want to turn, as { vehicle, place, lamps, side },
  // where `place` is how the vehicle is drawn, `lamps` are those of its model and `side` is 1 for
  // right and -1 for left.
  function update(signalling, frameTime) {
    time += frameTime;
    let drawn = 0;
    for (const { vehicle, place, lamps, side } of signalling) {
      if (!isLit(time, vehicle)) continue;
      const matrix = getPlacementMatrix(place);
      for (const [x, y, z] of lamps) {
        if (x * side < 0) continue;
        lamp.set(x, y, z).applyMatrix4(matrix);
        places.setXYZ(drawn++, lamp.x, lamp.y, lamp.z);
      }
    }
    geometry.setDrawRange(0, drawn);
    points.visible = drawn > 0;
    places.needsUpdate = true;
  }

  update([], 0);
  return { points, update };
}
