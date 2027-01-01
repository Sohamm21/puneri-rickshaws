import * as THREE from 'three';
import { easeBetween, lerp } from '../../../../shared/math.js';
import { createPuffPicture, PUFFS_ACROSS } from './puffPicture.js';
import { MOST_LAMPS, SMOKE_FRAGMENT, SMOKE_VERTEX } from './smokeShaders.js';

const MOST = 4000;
// The colours of what flies about, as linear red, green and blue.
export const SMOKE_KINDS = {
  tyre: { colour: [0.72, 0.72, 0.74], rise: 0.85, drag: 2.3, swirl: 1.1 },
  dust: { colour: [0.5, 0.39, 0.27], rise: 0.12, drag: 2.9, swirl: 0.6 },
  black: { colour: [0.03, 0.03, 0.033], rise: 1.1, drag: 2.6, swirl: 1.3 },
  // The thick smoke of a silencer at night, which hardly takes the light of the street lamps.
  soot: { colour: [0.009, 0.012, 0.019], rise: 1.1, drag: 2.6, swirl: 1.3 },
  // Burning gas, far brighter than whatever shines on it.
  flame: { colour: [14, 5, 1.5], rise: 0.8, drag: 5, swirl: 0.6 },
  exhaust: { colour: [0.3, 0.31, 0.34], rise: 0.4, drag: 2.2, swirl: 0.7 },
  mote: { colour: [0.9, 0.8, 0.66], rise: 0, drag: 0.6, swirl: 0.25 }
};
const NOWHERE = new THREE.Vector4(0, -1000, 0, 0.01);

function createGeometry() {
  const geometry = new THREE.InstancedBufferGeometry();
  const corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const name of ['place', 'look', 'tint']) {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
  }
  return geometry;
}

// Smoke and dust of the film, in soft puffs that grow, slow down, curl, drift with the `wind` and come apart. `random`
// returns numbers from 0 to 1, and `getGround` how high the road is at x, z.
export function createSmoke({ random, getGround, wind = { x: 0.35, z: 0.2 } }) {
  const geometry = createGeometry();
  const lamps = (create) => ({ value: Array.from({ length: MOST_LAMPS }, create) });
  const uniforms = {
    puffs: { value: createPuffPicture() },
    depth: { value: null },
    pictureSize: { value: new THREE.Vector2() },
    range: { value: new THREE.Vector2() },
    shadowPicture: { value: null },
    shadowMatrix: { value: new THREE.Matrix4() },
    hasShadow: { value: 0 },
    sunColour: { value: new THREE.Vector3() },
    sunFrom: { value: new THREE.Vector3(0, 1, 0) },
    above: { value: new THREE.Vector3() },
    below: { value: new THREE.Vector3() },
    lampPlaces: lamps(() => NOWHERE.clone()),
    lampWays: lamps(() => new THREE.Vector4(0, -1, 0, -1.01)),
    lampColours: lamps(() => new THREE.Vector3())
  };
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      vertexShader: SMOKE_VERTEX,
      fragmentShader: SMOKE_FRAGMENT,
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      toneMapped: false
    })
  );
  mesh.frustumCulled = false;
  let puffs = [];

  // Lets one puff go at `place` with a `velocity`, both { x, y, z }. It starts `size` metres wide and grows towards
  // `size` times `growth`, lives `life` seconds, and is as thick as `opacity`.
  function add(
    kind,
    place,
    velocity,
    { size, growth = 4, life, opacity, softness = 0.35 }
  ) {
    if (puffs.length >= MOST) return;
    puffs.push({
      ...SMOKE_KINDS[kind],
      x: place.x,
      y: place.y,
      z: place.z,
      velocity: { ...velocity },
      size: size * (0.75 + random() * 0.5),
      growth,
      life: life * (0.7 + random() * 0.6),
      opacity: opacity * (0.7 + random() * 0.6),
      softness,
      age: 0,
      turn: random() * Math.PI * 2,
      spin: (random() - 0.5) * 1.1,
      number: Math.floor(random() * PUFFS_ACROSS ** 2),
      phase: random() * 100
    });
  }

  function movePuff(puff, dt) {
    const { velocity, drag, rise, swirl, phase } = puff;
    puff.age += dt;
    const slowing = Math.exp(-drag * dt);
    const settled = easeBetween(0, 1.2, puff.age);
    velocity.x = lerp(wind.x * settled, velocity.x, slowing);
    velocity.z = lerp(wind.z * settled, velocity.z, slowing);
    velocity.y = lerp(rise * (1 - puff.age / puff.life / 2), velocity.y, slowing);
    const curl = swirl * dt * settled;
    puff.x +=
      velocity.x * dt + Math.sin(puff.y * 2.1 + puff.age * 1.3 + phase) * curl * 0.5;
    puff.y +=
      velocity.y * dt + Math.sin(puff.x * 1.7 + puff.age * 1.1 + phase) * curl * 0.25;
    puff.z +=
      velocity.z * dt + Math.cos(puff.x * 1.9 + puff.age * 1.2 + phase) * curl * 0.5;
    puff.turn += puff.spin * dt * (1 + 2 * slowing);
  }

  // Quick at first, then ever slower.
  const getSize = ({ size, growth, age, life }) =>
    size * (1 + (growth - 1) * (1 - Math.exp((-3 * age) / life)) * 1.05);

  function getOpacity({ opacity, age, life }) {
    const share = age / life;
    return opacity * easeBetween(0, 0.03, share) * (1 - easeBetween(0.25, 1, share));
  }

  // Lets so many seconds go by.
  function update(dt) {
    for (const puff of puffs) {
      movePuff(puff, dt);
      // It spreads over the road instead of going into it.
      const lowest = getGround(puff.x, puff.z) + getSize(puff) * 0.3;
      if (puff.y < lowest) puff.y = lerp(puff.y, lowest, 1 - Math.exp(-9 * dt));
    }
    puffs = puffs.filter(({ age, life }) => age < life);
  }

  // Takes away the puffs for which `isInTheWay` says so. For the moment of a cut only, or somebody would see them go.
  function takeAway(isInTheWay) {
    puffs = puffs.filter((puff) => !isInTheWay(puff));
  }

  // Hands the puffs to the graphics card, those far from the `camera` first.
  function show(camera) {
    const { x, y, z } = camera.position;
    for (const puff of puffs)
      puff.distance = (puff.x - x) ** 2 + (puff.y - y) ** 2 + (puff.z - z) ** 2;
    puffs.sort((one, other) => other.distance - one.distance);
    const { place, look, tint } = geometry.attributes;
    puffs.forEach((puff, i) => {
      const share = puff.age / puff.life;
      place.setXYZW(i, puff.x, puff.y, puff.z, getSize(puff));
      look.setXYZW(i, puff.turn, getOpacity(puff), puff.number, share * 0.4);
      tint.setXYZW(i, ...puff.colour, puff.softness);
    });
    for (const attribute of [place, look, tint]) attribute.needsUpdate = true;
    geometry.instanceCount = puffs.length;
    mesh.visible = puffs.length > 0;
    uniforms.range.value.set(camera.near, camera.far);
  }

  return { mesh, uniforms, add, update, show, takeAway, clear: () => (puffs = []) };
}
