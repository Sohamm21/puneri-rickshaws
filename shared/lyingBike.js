import { BIKE, LYING_BIKE } from './config.js';
import { clamp } from './math.js';
import { getDirections } from './traffic/impact.js';
import { getBelievedSpeed, getVehicleNumbers } from './vehicles.js';

// How the pages and the server tell each other about a shove: whole numbers, in thousandths.
const STEPS = 1000;
const COUNT = 3;

// The ground that a player's bike covers while it lies on its `side`, 1 for its right and -1 for its left, as
// { x, z, yaw, halfWidth, halfLength }. It tips over beside its wheels, so its middle is not where it stood.
export function getLyingFootprint({ x, z, yaw }, side) {
  const { across, halfWidth } = LYING_BIKE;
  const { right } = getDirections(yaw);
  return {
    x: x + right.x * side * across,
    z: z + right.z * side * across,
    yaw,
    halfWidth,
    halfLength: BIKE.halfLength
  };
}

// Whether a bike lies flat on the road, `sinceFall` seconds after it was hit. Before that it is still going over, and no
// wheel can be on top of it.
export function isFlat(sinceFall) {
  return sinceFall >= BIKE.fall.overTime && sinceFall < BIKE.fall.downTime;
}

// What happens to a `vehicle` of vehicles.js that drives into a lying bike with `closing` metres a second: 'stop' if it
// is too slow to climb it, 'over' if its wheels do, and 'fall' for a bike that is thrown off it.
export function judgeDriveOver(closing, vehicle) {
  const { leastClosing, fallClosing } = LYING_BIKE;
  if (closing < leastClosing) return 'stop';
  return vehicle === 'bike' && closing >= fallClosing ? 'fall' : 'over';
}

// How a lying bike is shoved by a `vehicle` that moves with `velocity` { x, z } and touches it at `point` { x, z }: the
// `push` { x, z } in metres a second and the `turn` to the left in radians a second. `footprint` is that of the bike.
export function getShove(velocity, vehicle, point, footprint) {
  const { share, most, turn, mostTurn } = LYING_BIKE.shove;
  const { mass } = getVehicleNumbers(vehicle);
  const speed = Math.hypot(velocity.x, velocity.z);
  const pushed = Math.min((speed * share * mass) / (mass + BIKE.mass), most);
  const scale = speed && pushed / speed;
  const push = { x: velocity.x * scale, z: velocity.z * scale };
  const arm = { x: point.x - footprint.x, z: point.z - footprint.z };
  // Pushed beside its middle it turns, and through the middle it does not.
  const twist = (arm.z * push.x - arm.x * push.z) * turn;
  return { push, turn: clamp(twist, -mostTurn, mostTurn) };
}

// The message for a shove.
export function packShove({ push, turn }) {
  return [push.x, push.z, turn].map((number) => Math.round(number * STEPS));
}

// Reads such a message from anybody, cut down to what a shove can be. Returns null if it makes no sense.
export function readShove(message) {
  if (!Array.isArray(message) || message.length !== COUNT) return null;
  if (!message.every(Number.isInteger)) return null;
  const [x, z, turn] = message.map((step) => step / STEPS);
  const { most, mostTurn } = LYING_BIKE.shove;
  const scale = Math.min(1, most / (Math.hypot(x, z) || 1));
  return {
    push: { x: x * scale, z: z * scale },
    turn: clamp(turn, -mostTurn, mostTurn)
  };
}

// Whether somebody in the driving state `driver` can have touched the lying bike of the driving state `bike`, as far as
// the server knows where both are. That may be a moment old.
export function canTouchLyingBike(driver, bike) {
  const apart = Math.hypot(driver.x - bike.x, driver.z - bike.z);
  const late = getBelievedSpeed(driver.vehicle) * LYING_BIKE.lateTime;
  return apart <= driver.halfLength + BIKE.halfLength + LYING_BIKE.across + late;
}
