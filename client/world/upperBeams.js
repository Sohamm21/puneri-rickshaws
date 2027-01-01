import * as THREE from 'three';
import { UPPER_BEAM, VEHICLE_LIGHTS } from '../../shared/config.js';
import { easeBetween, lerp } from '../../shared/math.js';
import { createLightBeams, createLightPools } from './traffic/lampBeams.js';
import { createLampPoints } from './traffic/lampPoints.js';

const MAX_LAMPS = 2;
// Warm white halogen, about 3200 K.
const COLOUR = new THREE.Color(0xffe6c4);
// How strong it is on the road and in the air, as [by day, at night].
const STRENGTH = { pool: [0.1, 1], air: [0.03, 0.2] };
// One card can only make the road twice as bright. Rivals have no real head lamp as the player has, so their light is
// drawn over itself, and that of the player adds only a share to the real one.
const CARDS = { own: 1, rival: 2 };
const OWN_POOL_SHARE = 0.6;
// Size of the glow, where 2 is about a metre. From the side its bright middle just fills the glass, and it grows for
// whoever looks into it, as [by day, at night]. An eye sees glare as an angle, so it is at most `widest` for each
// metre away.
const GLOW = { beside: 2.6, into: [9, 16], widest: 1.3, from: 0.6 };
const POOL = { ...VEHICLE_LIGHTS.pool, reach: UPPER_BEAM.reach, halfWidth: 6.5 };
const AIR = { reach: 13, halfWidths: [0.08, 1.3], drop: 0.01 };
// What it adds to the real head lamp of the player, and how many metres ahead that meets the road.
const OWN = { boost: 0.5, aim: 24 };

// Size of the glow of a lamp `distance` away. `facing` is 1 for somebody who looks straight into it and 0
// from the side, and `nightfall` goes from 0 by day to 1.
export function getGlareSize(facing, distance, nightfall) {
  const looksInto = easeBetween(GLOW.from, 1, facing);
  const size = lerp(GLOW.beside, lerp(...GLOW.into, nightfall), looksInto);
  return Math.min(size, distance * GLOW.widest);
}

// Sets the one real head lamp of the player, `beam`, which usually has this `strength` at night and meets the road
// `aim` metres ahead. `flash` is how much of the upper beam is on, from 0 to 1.
export function setHeadlampBeam(beam, { strength, aim }, nightfall, flash) {
  beam.intensity = strength * nightfall * (1 + OWN.boost * flash);
  beam.target.position.z = -lerp(aim, OWN.aim, flash);
}

// Returns a function that says where `lamps` { x, y, z }, which are fixed to `group`, are in the world and which way
// they shine, as { lamps, yaw }.
export function createLampReader(group, lamps) {
  const places = lamps.map(() => new THREE.Vector3());
  const ahead = new THREE.Vector3();
  return () => {
    group.updateWorldMatrix(true, false);
    places.forEach((place, i) => place.copy(lamps[i]).applyMatrix4(group.matrixWorld));
    ahead.set(0, 0, -1).transformDirection(group.matrixWorld);
    return { lamps: places, yaw: Math.atan2(-ahead.x, -ahead.z) };
  };
}

// The upper beams of up to `count` vehicles: a glow round each lamp, and their light on the road and in the dusty air.
// It is painted and no real light: three draw calls for all of them, and only while one is on.
export function createUpperBeams(count) {
  const glow = createLampPoints(count * MAX_LAMPS);
  const pools = createLightPools(count * CARDS.rival, POOL);
  const beams = createLightBeams(count * MAX_LAMPS, AIR);
  const layers = [glow, pools, beams];
  const group = new THREE.Group().add(glow.points, pools.mesh, beams.mesh);
  const middle = new THREE.Vector3();
  let nightfall = 0;

  // `flashing` lists the vehicles whose upper beam is on, as { lamps, yaw, roadHeight, strength, isOwn }, with the
  // lamps in the world and a `strength` from 0 to 1. `eye` is where the camera is.
  function show(flashing, eye) {
    group.visible = flashing.length > 0;
    for (const layer of layers) layer.clear();
    for (const { lamps, yaw, roadHeight, strength, isOwn = false } of flashing) {
      const facing = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
      const inAir = strength * lerp(...STRENGTH.air, nightfall);
      middle.set(0, 0, 0);
      for (const lamp of lamps) {
        middle.addScaledVector(lamp, 1 / lamps.length);
        const [x, z] = [eye.x - lamp.x, eye.z - lamp.z];
        const look = (x * facing.x + z * facing.z) / (Math.hypot(x, z) || 1);
        const size = getGlareSize(look, lamp.distanceTo(eye), nightfall);
        const height = Math.max(0.1, lamp.y - roadHeight);
        glow.add(lamp, { colour: COLOUR, size, strength, facing, height });
        beams.add(lamp, yaw, { colour: COLOUR, strength: inAir });
      }
      middle.y = roadHeight + POOL.height;
      const spread = lamps.length > 1 ? lamps[0].distanceTo(lamps[1]) / 2 : 0;
      const share = isOwn ? OWN_POOL_SHARE : 1;
      const onRoad = share * strength * lerp(...STRENGTH.pool, nightfall);
      for (let i = 0; i < (isOwn ? CARDS.own : CARDS.rival); i++)
        pools.add(middle, yaw, { colour: COLOUR, strength: onRoad, spread });
    }
    for (const layer of layers) layer.show();
  }

  group.visible = false;
  return { group, show, setNightfall: (amount) => (nightfall = amount) };
}
