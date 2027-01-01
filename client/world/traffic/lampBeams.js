import * as THREE from 'three';
import { VEHICLE_LIGHTS } from '../../../shared/config.js';

const { pool: POOL, beam: BEAM } = VEHICLE_LIGHTS;
const toFloat = (value) => value.toFixed(3);

// Cards of -1 to 1 across and 0 to 1 along, one for each copy.
const CARD = {
  corners: [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0],
  index: [0, 1, 2, 0, 2, 3]
};

// `start` is where the light comes from and which way it goes, `shine` its colour times its strength and half
// the metres between the two lamps.
const VERTEX_PARS = /* glsl */ `
attribute vec4 start;
attribute vec4 shine;
varying vec2 vSpot;
varying vec4 vShine;
`;

// The light on the road. The card lies flat, and counts as a little nearer than it is, because the tar is
// higher in the middle.
const createPoolVertex = (pool) => /* glsl */ `
${VERTEX_PARS}
void main() {
  vSpot = vec2(position.x * ${toFloat(pool.halfWidth)}, position.y * ${toFloat(pool.reach)});
  vShine = shine;
  vec2 ahead = vec2(-sin(start.w), -cos(start.w));
  vec2 across = vec2(-ahead.y, ahead.x);
  vec2 spot = start.xz + ahead * vSpot.y + across * vSpot.x;
  vec4 seen = viewMatrix * vec4(spot.x, start.y, spot.y, 1.0);
  gl_Position = projectionMatrix * seen;
  vec4 nearer = projectionMatrix * vec4(seen.xyz * ${toFloat(1 - pool.nearerShare)}, 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}
`;

const createPoolFragment = (pool) => /* glsl */ `
varying vec2 vSpot;
varying vec4 vShine;
void main() {
  float width = 0.7 + 0.19 * vSpot.y;
  vec2 away = (vSpot.x + vec2(-vShine.w, vShine.w)) / width;
  vec2 lobes = exp(-away * away);
  float along = vSpot.y / ${toFloat(pool.reach)};
  float light = max(lobes.x, lobes.y) * smoothstep(0.02, 0.25, along);
  light *= (1.0 - smoothstep(0.3, 1.0, along));
  light *= 1.0 - smoothstep(0.7, 1.0, abs(vSpot.x) / ${toFloat(pool.halfWidth)});
  gl_FragColor = vec4(vShine.rgb * light, 1.0);
}
`;

// The light in the dusty air. The card turns round its middle line to face the camera.
const createBeamVertex = (beam) => /* glsl */ `
${VERTEX_PARS}
void main() {
  vSpot = position.xy;
  vec3 ahead = vec3(-sin(start.w), ${toFloat(-beam.drop)}, -cos(start.w));
  vec3 middle = start.xyz + ahead * position.y * ${toFloat(beam.reach)};
  vec3 toCamera = normalize(cameraPosition - middle);
  vec3 across = cross(ahead, toCamera);
  float sideways = length(across);
  // Somebody who looks into the beam would see that it is flat.
  vShine = shine * smoothstep(0.1, 0.7, sideways);
  float width = mix(${beam.halfWidths.map(toFloat).join(', ')}, position.y);
  vec3 spot = middle + across / max(sideways, 0.01) * position.x * width;
  gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
}
`;

const BEAM_FRAGMENT = /* glsl */ `
varying vec2 vSpot;
varying vec4 vShine;
void main() {
  float across = 1.0 - vSpot.x * vSpot.x;
  float along = (1.0 - vSpot.y) * (1.0 - vSpot.y);
  gl_FragColor = vec4(vShine.rgb * across * across * along, 1.0);
}
`;

// Up to `count` cards in one draw call, with `add` for each one in a picture.
function createCards(count, material) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(CARD.corners, 3));
  geometry.setIndex(CARD.index);
  const [starts, shines] = ['start', 'shine'].map((name) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return attribute;
  });
  const mesh = new THREE.Mesh(geometry, material);
  // They move, so a fixed bounding box would hide them.
  mesh.frustumCulled = false;
  let drawn = 0;

  function clear() {
    drawn = 0;
  }

  // Adds the light that starts at `place` towards `yaw`. `spread` is half the metres between two lamps.
  function add(place, yaw, { colour, strength, spread = 0 }) {
    starts.setXYZW(drawn, place.x, place.y, place.z, yaw);
    const { r, g, b } = colour;
    shines.setXYZW(drawn++, r * strength, g * strength, b * strength, spread);
  }

  function show() {
    geometry.instanceCount = drawn;
    mesh.visible = drawn > 0;
    starts.needsUpdate = true;
    shines.needsUpdate = true;
  }

  return { mesh, clear, add, show };
}

const SHARED = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false
};

// The light of up to `count` vehicles on the road. It makes what is there brighter instead of covering it, so
// the tar and the painted lines stay visible in it. `numbers` are like those of VEHICLE_LIGHTS.pool.
export function createLightPools(count, numbers = POOL) {
  const material = new THREE.ShaderMaterial({
    ...SHARED,
    vertexShader: createPoolVertex(numbers),
    fragmentShader: createPoolFragment(numbers),
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.OneFactor
  });
  return createCards(count, material);
}

// The faint light of up to `count` head lamps in the air. `numbers` are like those of VEHICLE_LIGHTS.beam.
export function createLightBeams(count, numbers = BEAM) {
  const material = new THREE.ShaderMaterial({
    ...SHARED,
    vertexShader: createBeamVertex(numbers),
    fragmentShader: BEAM_FRAGMENT,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor
  });
  const cards = createCards(count, material);
  cards.mesh.renderOrder = 1;
  return cards;
}
