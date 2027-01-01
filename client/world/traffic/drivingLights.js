import * as THREE from 'three';
import { VEHICLE_LIGHTS } from '../../../shared/config.js';
import { clamp } from '../../../shared/math.js';
import { getPlacementMatrix } from '../../geometry.js';
import { createLightBeams, createLightPools } from './lampBeams.js';
import { createLampPoints } from './lampPoints.js';

const MAX_LAMPS = 2;
const {
  front: FRONT,
  tail: TAIL,
  pool: POOL,
  beam: BEAM,
  points: POINTS
} = VEHICLE_LIGHTS;
const BULB = new THREE.Color(FRONT.bulb);
const LED = new THREE.Color(FRONT.led);
const RED = new THREE.Color(TAIL.colour);
const BRAKING = new THREE.Color(TAIL.brakeColour);

// How much is left of something at `distance` that fades between the two metres of `fade`.
function getShareLeft(distance, [from, to]) {
  return clamp((to - distance) / (to - from), 0, 1);
}

// Everything that shines on up to `count` vehicles when it gets dark: their head lamps with the light on the
// road and in the air, and their tail lamps. Three draw calls for all of them.
export function createDrivingLights(count) {
  const glow = createLampPoints(count * MAX_LAMPS * 2);
  const pools = createLightPools(count);
  const beams = createLightBeams(count * MAX_LAMPS);
  const layers = [glow, pools, beams];
  const group = new THREE.Group();
  group.add(glow.points, pools.mesh, beams.mesh);
  const place = new THREE.Vector3();
  const middle = new THREE.Vector3();
  let nightfall = 0;

  function setNightfall(amount) {
    nightfall = amount;
    group.visible = amount > 0;
  }

  // The lamps ahead, and what they light up.
  function addFront({ place: vehicle, lights, look, distance }, ahead) {
    const lamps = lights.front;
    if (lamps.length === 0) return;
    const matrix = getPlacementMatrix(vehicle);
    const colour = look < FRONT.ledShare ? LED : BULB;
    const strength = nightfall * getShareLeft(distance, POINTS.fade);
    const inAir = nightfall * BEAM.strength * getShareLeft(distance, BEAM.fade);
    middle.set(0, 0, 0);
    for (const lamp of lamps) {
      place.fromArray(lamp).applyMatrix4(matrix);
      middle.addScaledVector(place, 1 / lamps.length);
      glow.add(place, {
        colour,
        size: FRONT.size,
        strength,
        facing: ahead,
        height: lamp[1]
      });
      if (inAir > 0) beams.add(place, vehicle.yaw, { colour, strength: inAir });
    }
    const onRoad = nightfall * POOL.strength * getShareLeft(distance, POOL.fade);
    if (onRoad === 0) return;
    middle.y = vehicle.y + POOL.height;
    const spread = lamps.length > 1 ? Math.abs(lamps[0][0]) : 0;
    pools.add(middle, vehicle.yaw, { colour, strength: onRoad, spread });
  }

  // The lamps behind, brighter while it brakes.
  function addRear({ place: vehicle, lights, isBraking, distance }, ahead) {
    const matrix = getPlacementMatrix(vehicle);
    const look = isBraking ? TAIL.braking : TAIL.driving;
    const strength = nightfall * look.strength * getShareLeft(distance, POINTS.fade);
    const facing = { x: -ahead.x, z: -ahead.z };
    for (const lamp of lights.rear) {
      place.fromArray(lamp).applyMatrix4(matrix);
      const colour = isBraking ? BRAKING : RED;
      glow.add(place, { colour, size: look.size, strength, facing, height: lamp[1] });
    }
  }

  // `driving` lists the vehicles on the road as { place, lights, look, isBraking, distance }, where `place` is how
  // the vehicle is drawn, `lights` are the { front, rear } lamps of its model, `look` its number from 0 to
  // 1, and `distance` how far away it is.
  function update(driving) {
    if (nightfall === 0) return;
    for (const layer of layers) layer.clear();
    for (const vehicle of driving) {
      const { yaw } = vehicle.place;
      const ahead = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
      addFront(vehicle, ahead);
      addRear(vehicle, ahead);
    }
    for (const layer of layers) layer.show();
  }

  setNightfall(0);
  return { group, update, setNightfall };
}
