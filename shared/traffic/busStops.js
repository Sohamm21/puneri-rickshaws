import { BUS_STOP, STREET, TRAFFIC } from '../config.js';
import { clamp, lerp } from '../math.js';
import { isMoveSafe } from './laneChoice.js';
import { getAlong, getHalfWidthOnRoad } from './roadView.js';
import { getRoom, keepInRoom } from './roomOnRoad.js';

// From the middle of the road to that of a bus beside the kerb.
const BESIDE = STREET.roadHalfWidth - BUS_STOP.kerbGap - TRAFFIC.kinds.bus.halfWidth;
// Metres that the corners of a bus keep from the kerb.
const CORNER_ROOM = 0.1;
// Seconds that a bus needs to straighten up.
const STRAIGHTENING_TIME = 0.7;
// Slower than this, in metres a second, somebody stays at a bus stop instead of driving through it.
const STAYING = 2;
// Metres that a bus needs free in front of and behind it, and beside it.
const ROOM_AROUND = { along: 1.2, across: 0.1 };
// How many metres a bus gets closer to the kerb for each metre that it drives.
const SIDE_SHARE = 0.17;

// The sideways position beside the kerb somewhere along `path`. The line of a trip moves over before a turn, so this is
// not the same everywhere.
function getKerbLine(path, distance, side) {
  const place = distance / path.step;
  const index = Math.floor(place);
  const getLine = (i) => path.read(i * path.step).room.line;
  return side * BESIDE - lerp(getLine(index), getLine(index + 1), place - index);
}

// Whether a bus is far enough from the kerb to drive on like everybody else, without parked vehicles in its way.
function isAwayFromKerb({ path, distance, offset }, side) {
  return (getKerbLine(path, distance, side) - offset) * side > BUS_STOP.wayOut;
}

// The largest angle to the road at which no corner of a bus at a stop gets over the kerb. Everybody else can turn as
// they like.
export function getMostHeading(vehicle) {
  if (!vehicle.halt) return Infinity;
  const { side } = vehicle.halt.stop;
  const { distance, offset, path, halfWidth, halfLength, speed, heading } = vehicle;
  // Where it will be in a moment, because it cannot straighten up at once.
  const soon = offset + speed * Math.sin(heading) * STRAIGHTENING_TIME;
  const toKerb = (getKerbLine(path, distance, side) - soon) * side;
  const free = toKerb + BUS_STOP.kerbGap - CORNER_ROOM;
  return Math.asin(clamp(free / Math.hypot(halfWidth, halfLength), 0, 1));
}

// Where a bus stands at each stop that a trip passes, as { distance, offset, side } of its middle along `path`. `side`
// is -1 if the kerb is on its left. `stops` are those of a map, with their distance along `path` already found.
export function placeBusStops(path, stops, mainRoad) {
  return stops.map(({ side: sideName, roadDistance, distance: near }) => {
    const side = sideName === 'east' ? 1 : -1;
    const { x, z } = mainRoad.at(roadDistance - BUS_STOP.door);
    const { distance } = path.locate(x, z, near);
    return { distance, offset: getKerbLine(path, distance, side), side };
  });
}

// The next stop that a bus should think about, or null.
function findNextStop(vehicle) {
  const isNear = (stop) => {
    const metres = getAlong(vehicle, vehicle.distance, stop.distance);
    return metres > 0 && metres < BUS_STOP.notice;
  };
  const next = vehicle.path.busStops?.find(isNear) ?? null;
  if (!next) vehicle.passedStop = null;
  return next === vehicle.passedStop ? null : next;
}

// The middle of the lane that is closest to `offset`, as far as this vehicle can drive there.
function getNearestLane(vehicle, offset) {
  const { lanes } = getRoom(vehicle);
  const away = (lane) => Math.abs(lane - offset);
  const nearest = lanes.reduce((one, other) => (away(other) < away(one) ? other : one));
  return keepInRoom(nearest, vehicle);
}

// Whether somebody else stays where the bus wants to stand.
function isTaken(vehicle, stop, others) {
  return others.some((other) => {
    if (other.isPerson || Math.abs(other.velocity) > STAYING) return false;
    const along = Math.abs(getAlong(vehicle, other.distance, stop.distance));
    const across = Math.abs(other.offset - stop.offset);
    return (
      along < vehicle.halfLength + other.halfLength + ROOM_AROUND.along &&
      across < vehicle.halfWidth + getHalfWidthOnRoad(other) + ROOM_AROUND.across
    );
  });
}

// Goes on to the next part of a halt.
function enter(vehicle, phase) {
  vehicle.halt.phase = phase;
  vehicle.halt.time = 0;
}

// Leaves out the stop, or what is left of the halt. A bus that is already beside the kerb has to get out of there.
export function giveUpHalt(vehicle) {
  if (!vehicle.halt) return;
  vehicle.passedStop = vehicle.halt.stop;
  if (!isAwayFromKerb(vehicle, vehicle.halt.stop.side)) {
    enter(vehicle, 'waiting');
    return;
  }
  vehicle.halt = null;
}

// Whether a bus on its way to `stop` can still halt there, `metres` before it.
function canHalt(vehicle, stop, metres, others) {
  const kerbLine = getKerbLine(vehicle.path, vehicle.distance, stop.side);
  const beside = Math.abs(kerbLine - vehicle.offset);
  return (
    vehicle.halt.time < BUS_STOP.longestApproach &&
    beside < BUS_STOP.mostBeside + metres * SIDE_SHARE &&
    !isTaken(vehicle, stop, others)
  );
}

// On the way to the stop: first into the lane beside the kerb, then out of it.
function approach(vehicle, others, dt) {
  const { halt } = vehicle;
  const { stop } = halt;
  const metres = getAlong(vehicle, vehicle.distance, stop.distance);
  const isPullingIn = metres < BUS_STOP.pullIn;
  if (isPullingIn) {
    halt.time += dt;
    if (!canHalt(vehicle, stop, metres, others)) {
      giveUpHalt(vehicle);
      return;
    }
    if (metres < BUS_STOP.reach) {
      enter(vehicle, 'standing');
      return;
    }
  }
  halt.signal = isPullingIn ? stop.side : 0;
  const kerbLine = getKerbLine(vehicle.path, vehicle.distance, stop.side);
  halt.offset = isPullingIn ? kerbLine : getNearestLane(vehicle, kerbLine);
  const speed = Math.sqrt(2 * BUS_STOP.braking * metres);
  halt.acceleration = (speed - vehicle.speed) * BUS_STOP.firmness - BUS_STOP.braking;
}

// Whether a bus that wants to leave its stop stands and waits until those beside it have passed. They would wait for it
// too otherwise, because it is at an angle by then.
export function isLettingPass({ halt, speed }) {
  return halt?.phase === 'leaving' && speed < STAYING;
}

// Back into the lane beside the kerb, once it has begun to drive.
function pullOut(vehicle) {
  const { halt } = vehicle;
  halt.offset = getNearestLane(vehicle, vehicle.offset);
  halt.signal = -halt.stop.side;
  halt.acceleration = (BUS_STOP.leaving - vehicle.speed) * BUS_STOP.firmness;
  if (isAwayFromKerb(vehicle, halt.stop.side)) vehicle.halt = null;
}

// Lets a bus halt at the stops of its trip. While it does, `vehicle.halt` says what it wants: `isStanding`, or else the
// sideways position `offset`, the most that it speeds up, `acceleration`, and the `signal` of its indicators. A halt
// always ends: when somebody is at the stop or in the way, the bus drives past.
export function updateHalt(vehicle, others, dt) {
  if (!vehicle.halt) {
    const stop = findNextStop(vehicle);
    if (!stop) return;
    vehicle.halt = { stop, phase: 'approach', time: 0, signal: 0, isStanding: false };
  }
  const { halt } = vehicle;
  if (halt.phase === 'approach') approach(vehicle, others, dt);
  if (halt.phase === 'standing') {
    halt.time += dt;
    halt.signal = 0;
    vehicle.passedStop = halt.stop;
    if (halt.time > BUS_STOP.halt) enter(vehicle, 'waiting');
  }
  if (halt.phase === 'waiting') {
    halt.time += dt;
    halt.signal = -halt.stop.side;
    const isFree = isMoveSafe(vehicle, others, getNearestLane(vehicle, vehicle.offset));
    if (isFree || halt.time > BUS_STOP.patience) enter(vehicle, 'leaving');
  }
  if (halt.phase === 'leaving') pullOut(vehicle);
  halt.isStanding = halt.phase === 'standing' || halt.phase === 'waiting';
}
