import { PASSENGERS, PEOPLE } from '../../../shared/config.js';
import { clamp, smoothingFactor } from '../../../shared/math.js';
import { createStride } from '../../../shared/people/bodyMotion.js';
import { BODY_ROOM } from '../../../shared/people/crosserPlaces.js';
import {
  describeRickshaw,
  isTouching,
  seenFrom
} from '../../../shared/people/crosserRickshaws.js';
import {
  getVisibility,
  startFall,
  throwOver,
  updateFall
} from '../../../shared/people/fallenPerson.js';
import { findRoadAt } from '../../../shared/street/roadAt.js';

const { accident: ACCIDENT, crossing: CROSSING } = PEOPLE;
// Vehicles further away than this touch nobody, in metres.
const NEAR = 6;
// How quickly a body follows the kerb.
const GROUND_RATE = 14;

// Lets somebody at the kerb step out of the way of a slow vehicle, but not far from their spot.
function stepAside({ placement, home }, vehicle, { across }, dt) {
  const side = Math.sign(across) || 1;
  const missing = vehicle.halfWidth + BODY_ROOM - Math.abs(across);
  const step = side * Math.min(missing, CROSSING.hurrySpeed * dt);
  const x = placement.x + vehicle.right.x * step;
  const z = placement.z + vehicle.right.z * step;
  if (Math.hypot(x - home.x, z - home.z) > PASSENGERS.stepAside) return;
  Object.assign(placement, { x, z });
}

// Lets a `stander` of passengers/index.js meet the player's vehicle, given as a driving state. A slow one only makes
// them step aside, and whoever walks goes round it by themselves. Returns whether they were run over, and then lie down with `fallOn`.
export function meetVehicle(map, stander, state, dt) {
  const { placement } = stander;
  if (Math.hypot(placement.x - state.x, placement.z - state.z) > NEAR) return false;
  const vehicle = describeRickshaw(map.road, state);
  const seen = seenFrom(vehicle, placement);
  if (!isTouching(seen, BODY_ROOM, vehicle)) return false;
  if (vehicle.speed <= ACCIDENT.knockdownSpeed) {
    if (!stander.walk) stepAside(stander, vehicle, seen, dt);
    return false;
  }
  const velocity = throwOver(vehicle, seen);
  const fall = startFall({ velocity, yaw: placement.yaw, pose: Math.random() });
  // Whoever walked lies where they were hit, and not where they once waited.
  const home = stander.walk ? { x: placement.x, z: placement.z } : stander.home;
  Object.assign(stander, createStride(0), { hand: 0, walk: null, home });
  Object.assign(placement, { fall, visibility: 1 });
  return true;
}

// Moves a fall on by one frame. Nobody slides into the wall behind them. Returns whether they are gone.
export function fallOn(map, { placement, home }, dt) {
  const { fall } = placement;
  const move = updateFall(fall, dt);
  const { path } = findRoadAt(map, home);
  const most = Math.abs(path.nearest(home.x, home.z).offset);
  const { distance, offset } = path.nearest(placement.x + move.x, placement.z + move.z);
  const { x, z } = path.at(distance, clamp(offset, -most, most));
  const ground = map.surfaceHeightAt(x, z);
  const y = placement.y + (ground - placement.y) * smoothingFactor(GROUND_RATE, dt);
  Object.assign(placement, { x, y, z, yaw: fall.yaw, visibility: getVisibility(fall) });
  return placement.visibility === 0;
}
