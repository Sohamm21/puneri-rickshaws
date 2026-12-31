import { TRAFFIC } from '../config.js';
import { areTouching } from '../street/footprint.js';
import { lerp, moveTowards } from '../math.js';
import { getPassingRange } from './roomOnRoad.js';
import { steerTowards } from './steering.js';

const { wayAround } = TRAFFIC;
const PATHS_TO_TRY = 16;
const STEP_TIME = 0.1;
const MAX_STEPS = 110;

// The ground a vehicle covers, as seen from above on a straightened road. It is `margin` metres
// larger on every side.
function getFootprint({ distance, offset, direction, heading, size }, margin) {
  return {
    x: offset,
    z: -distance,
    yaw: (direction > 0 ? 0 : Math.PI) - heading * direction,
    halfWidth: size.halfWidth + margin,
    halfLength: size.halfLength + margin
  };
}

// Distance from the middle of a vehicle to its corners.
function getReach({ halfWidth, halfLength }) {
  return Math.hypot(halfWidth, halfLength);
}

// Whether a vehicle is within `margin` metres of any of the `blockers`. Each one has the exact
// `footprint` it covers, so the empty corners beside somebody parked at an angle stay free.
export function isTouchingAny(vehicle, blockers, margin = 0) {
  if (blockers.length === 0) return false;
  const reach = getReach(vehicle.size) + margin;
  // Most checks are nowhere near, so the exact one is left for when it matters.
  const near = blockers.filter(({ footprint }) => {
    const across = footprint.x - vehicle.offset;
    const along = -footprint.z - vehicle.distance;
    return Math.hypot(across, along) < reach + getReach(footprint);
  });
  if (near.length === 0) return false;
  const footprint = getFootprint(vehicle, margin);
  return near.some((blocker) => areTouching(footprint, blocker.footprint));
}

function isPast({ distance, direction, size }, blockers) {
  return blockers.every(
    (blocker) =>
      (distance - blocker.distance) * direction > size.halfLength + blocker.halfLength
  );
}

// Moves a vehicle along its heading. Negative metres go backwards. A long one turns around its rear axle, so its middle
// swings to the side a little.
export function roll(vehicle, metres) {
  vehicle.distance += metres * vehicle.direction * Math.cos(vehicle.heading);
  vehicle.offset += metres * Math.sin(vehicle.heading);
  const { pivot = 0 } = vehicle.size;
  if (pivot > 0 && metres > 0 && vehicle.speed > 0)
    vehicle.offset += (vehicle.turnRate * pivot * metres) / vehicle.speed;
}

// Drives a copy of the vehicle ahead in time, to see whether it gets past without touching.
function canPass(vehicle, blockers, offset, isSlow, margin) {
  const ghost = { ...vehicle };
  for (let i = 0; i < MAX_STEPS; i++) {
    const isSlowingDown = isSlow || ghost.speed < TRAFFIC.creepSpeed;
    if (isSlowingDown) {
      const change = wayAround.braking * STEP_TIME;
      ghost.speed = moveTowards(ghost.speed, TRAFFIC.creepSpeed, change);
    }
    steerTowards(ghost, offset, STEP_TIME);
    roll(ghost, ghost.speed * STEP_TIME);
    if (isTouchingAny(ghost, blockers, margin)) return false;
    if (isPast(ghost, blockers)) return true;
  }
  return false;
}

// Sideways positions worth aiming for: the current plan, then the ones closest to it.
function listOffsets(vehicle) {
  const [least, most] = getPassingRange(vehicle);
  const offsets = Array.from({ length: PATHS_TO_TRY }, (_, i) =>
    lerp(least, most, i / (PATHS_TO_TRY - 1))
  );
  const effort = (offset) => Math.abs(offset - vehicle.offset);
  return [vehicle.wantedOffset, ...offsets.sort((a, b) => effort(a) - effort(b))];
}

function findWayForward(vehicle, blockers, isAllowed, margin) {
  const offsets = listOffsets(vehicle).filter(isAllowed);
  // Somebody already creeping has only one speed to try.
  const speeds = vehicle.speed > TRAFFIC.creepSpeed ? [false, true] : [true];
  for (const isSlow of speeds) {
    const offset = offsets.find((candidate) =>
      canPass(vehicle, blockers, candidate, isSlow, margin)
    );
    if (offset !== undefined) return { offset, isSlow, reverse: 0 };
  }
  return null;
}

// Straightens up while going back, which keeps most of what the vehicle had moved over.
export function rollBack(vehicle, metres) {
  roll(vehicle, -metres);
  vehicle.heading = moveTowards(vehicle.heading, 0, wayAround.straightening * metres);
}

// The shortest reverse after which there is a way forward.
function findWayBack(vehicle, blockers, isAllowed, margin) {
  const ghost = { ...vehicle, speed: 0, turnRate: 0 };
  const step = 0.25;
  for (let reverse = step; reverse <= wayAround.furthestBack; reverse += step) {
    rollBack(ghost, step);
    if (reverse % wayAround.reverseStep !== 0) continue;
    const way = findWayForward(ghost, blockers, isAllowed, margin);
    if (way) return { ...way, reverse };
  }
  return null;
}

// How to get past `blockers`: { offset, isSlow, reverse }, where `reverse` is how many metres to
// go back first. Returns null if there is no way. `isAllowed` can rule out sideways positions.
export function findWayAround(vehicle, blockers, { canReverse, isAllowed = () => true }) {
  // Someone already closer than the usual margin may leave as they are.
  const isClose = isTouchingAny(vehicle, blockers, wayAround.margin);
  const margin = isClose ? -wayAround.margin : wayAround.margin;
  return (
    findWayForward(vehicle, blockers, isAllowed, margin) ??
    (canReverse ? findWayBack(vehicle, blockers, isAllowed, wayAround.margin) : null)
  );
}
