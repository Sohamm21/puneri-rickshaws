import * as THREE from 'three';
import { getSkidWheels, createSkidMarks } from '../../../../client/world/skidMarks.js';
import { DAYLIGHT } from '../../../../client/world/daylight.js';
import { getVehicleNumbers } from '../../../../shared/vehicles.js';
import { createRandom } from '../../../../shared/random.js';
import { createDebris } from './debris.js';
import { createSmoke } from './smoke.js';
import { createSparks } from './sparks.js';
import { MOST_LAMPS } from './smokeShaders.js';

const SEED = 412;
// How many vehicles can leave marks on the road at once.
const MOST_TRAILS = 4;
const HEAD_LAMP = { colour: [1, 0.78, 0.42], strength: 9, reach: 16, cone: 0.86 };
const FLASH = { colour: 0xffa85a, reach: 26, decay: 1.6 };

// Everything that is in the film but not in the game: smoke, dust, sparks, bits that fly about, tyre marks of everybody,
// and a flash. `stage` is that of client/inspector.js. What is seen through the smoke is in `scene`, and the rest stands
// on the street itself. All of it moves by the time of the film.
export function createEffects({ scene: street }, getGround) {
  let random = createRandom(SEED);
  const tools = { random: () => random(), getGround };
  const smoke = createSmoke(tools);
  const sparks = createSparks(tools);
  const debris = createDebris(tools);
  const trails = Array.from({ length: MOST_TRAILS }, () =>
    createSkidMarks({ getGroundHeight: getGround })
  );
  const flash = new THREE.PointLight(FLASH.colour, 0, FLASH.reach, FLASH.decay);
  street.add(debris.group, flash, ...trails.map(({ mesh }) => mesh));
  const scene = new THREE.Scene();
  scene.add(smoke.mesh, sparks.mesh);
  const light = street.children.find((object) => object.isDirectionalLight);
  let flashLeft = 0;
  let flashStrength = 0;

  function setDepth(texture, { width, height }) {
    for (const { uniforms } of [smoke, sparks]) {
      uniforms.depth.value = texture;
      uniforms.pictureSize.value.set(width, height);
    }
  }

  // Takes the light of a time of day of daylight.js.
  function setTimeOfDay(name) {
    const { surroundings, light: daylight } = DAYLIGHT[name];
    const { uniforms } = smoke;
    const { x, y, z } = daylight.from;
    uniforms.sunFrom.value.set(x, y, z).normalize();
    const { r, g, b } = light.color;
    uniforms.sunColour.value.set(r, g, b).multiplyScalar(light.intensity / 2);
    uniforms.above.value.fromArray(surroundings.above);
    uniforms.below.value.fromArray(surroundings.below);
  }

  // Lets the head lamps of these driving states shine into the smoke, `share` of them if they have one, and the flash. A
  // state with a `glow` { colour, reach } is a lamp that shines to all sides from its x, y, z.
  function setLamps(states, isDark) {
    const { lampPlaces, lampWays, lampColours } = smoke.uniforms;
    for (let i = 0; i < MOST_LAMPS; i++) {
      const state = isDark ? states[i] : null;
      lampColours.value[i].set(0, 0, 0);
      if (!state) continue;
      if (state.glow) {
        lampPlaces.value[i].set(state.x, state.y, state.z, state.glow.reach);
        lampWays.value[i].set(0, -1, 0, -1.01);
        lampColours.value[i].fromArray(state.glow.colour);
        continue;
      }
      const [x, z] = [-Math.sin(state.yaw), -Math.cos(state.yaw)];
      const front = state.halfLength;
      lampPlaces.value[i].set(
        state.x + x * front,
        0.75,
        state.z + z * front,
        HEAD_LAMP.reach
      );
      lampWays.value[i].set(x, -0.05, z, HEAD_LAMP.cone);
      lampColours.value[i]
        .fromArray(HEAD_LAMP.colour)
        .multiplyScalar(HEAD_LAMP.strength * (state.share ?? 1));
    }
    if (flash.intensity === 0) return;
    const last = MOST_LAMPS - 1;
    const { x, y, z } = flash.position;
    lampPlaces.value[last].set(x, y, z, FLASH.reach);
    lampWays.value[last].set(0, -1, 0, -1.01);
    const { r, g, b } = flash.color;
    lampColours.value[last].set(r, g, b).multiplyScalar(flash.intensity * 0.3);
  }

  // Lights everything up for a moment.
  function flare(place, strength, seconds) {
    flash.position.set(place.x, place.y, place.z);
    flashLeft = seconds;
    flash.userData.seconds = seconds;
    flashStrength = strength;
  }

  // Lays the tyre marks of the vehicle number `index`, one of shared/vehicles.js, where it slides.
  function mark(index, state, vehicle, dt) {
    trails[index].update(
      getSkidWheels(state, getVehicleNumbers(vehicle)),
      state.skid,
      dt
    );
  }

  function update(dt) {
    smoke.update(dt);
    sparks.update(dt);
    debris.update(dt);
    flashLeft = Math.max(0, flashLeft - dt);
    const share = flashLeft / (flash.userData.seconds ?? 1);
    flash.intensity = flashStrength * share ** 2;
  }

  // Call when the camera is in its place, which is `eye` without the way through its lens.
  function show(camera, height, eye) {
    const { map: picture, matrix } = light.shadow;
    smoke.uniforms.hasShadow.value = picture ? 1 : 0;
    smoke.uniforms.shadowPicture.value = picture?.texture ?? null;
    smoke.uniforms.shadowMatrix.value.copy(matrix);
    smoke.show(camera);
    sparks.show(camera, height, eye);
    debris.show();
  }

  // Starts afresh, always with the same chances.
  function clear() {
    random = createRandom(SEED);
    flashLeft = 0;
    flash.intensity = 0;
    for (const part of [smoke, sparks, debris, ...trails]) part.clear();
  }

  return {
    scene,
    random: tools.random,
    getGround,
    smoke,
    sparks,
    debris,
    setDepth,
    setTimeOfDay,
    setLamps,
    flare,
    mark,
    update,
    show,
    clear
  };
}
