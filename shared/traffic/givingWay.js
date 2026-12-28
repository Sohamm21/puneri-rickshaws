import { TRIPS } from '../config.js';

const { givingWay: WAITING, turn: TURN } = TRIPS;
// Those who go the same way or towards a driver are within this cosine of the angle between them.
const SAME_WAY = 0.7;
const SLOW = 1;
// They wait this close to where the turn begins.
const AT_TURN = 3;
// How directly somebody has to come towards a turn to count, as a cosine.
const TOWARDS = 0.6;

// The next turn on the trip of a vehicle, as { turn, gap } with the metres to where it begins, or null. In
// the turn itself `gap` is below 0.
function findNextTurn({ path, distance }) {
  const { turns, length } = path;
  let next = null;
  let least = Infinity;
  for (const turn of turns) {
    const toEnd = (((turn.to - distance) % length) + length) % length;
    if (toEnd >= least) continue;
    least = toEnd;
    next = turn;
  }
  if (!next) return null;
  return { turn: next, gap: least - ((next.to - next.from + length) % length) };
}

// Which way a vehicle indicates: 1 for right, -1 for left and 0 for not at all. Making room for a horn comes
// before a turn.
export function getSignal({ horn, turnSignal = 0 }) {
  return horn?.signal || turnSignal;
}

// Whether `other`, with { place, speed }, gets to a turn before this vehicle is through.
function isComing({ turn, vehicle, time }, { place, speed, isGivingWay }) {
  if (isGivingWay && speed < SLOW) return false;
  const facing = Math.cos(place.yaw - vehicle.place.yaw);
  if (facing > SAME_WAY || (turn.side < 0 && facing < -SAME_WAY)) return false;
  const [x, z] = [turn.x - place.x, turn.z - place.z];
  const away = Math.hypot(x, z);
  if (away > WAITING.watch) return false;
  const towards = (-Math.sin(place.yaw) * x - Math.cos(place.yaw) * z) / (away || 1);
  if (away < WAITING.conflict) return speed > SLOW && towards > 0;
  return towards > TOWARDS && (away - WAITING.conflict) / Math.max(speed, 0.1) < time;
}

// Lets a vehicle indicate and give way at its next turn. `others` are all vehicles and rickshaws, as { place,
// speed }. Returns the metres to where it has to stop, or Infinity if it can go. Nobody waits for ever.
export function giveWay(vehicle, others, dt) {
  const next = findNextTurn(vehicle);
  const gap = next ? next.gap - vehicle.halfLength : Infinity;
  vehicle.turnSignal = next && next.gap < TURN.signalFrom ? next.turn.side : 0;
  vehicle.isGivingWay = false;
  if (gap > WAITING.notice || gap < -SLOW) {
    vehicle.waited = 0;
    return Infinity;
  }
  if (vehicle.speed < SLOW && gap < AT_TURN) vehicle.waited += dt;
  if (vehicle.waited > WAITING.longestWait) return Infinity;
  const isPushy = vehicle.waited > WAITING.patience || vehicle.size.habits === 'rash';
  const time = isPushy ? WAITING.pushyTime : WAITING.leastTime;
  const { turn } = next;
  vehicle.isGivingWay = others.some(
    (other) => other !== vehicle && isComing({ turn, vehicle, time }, other)
  );
  return vehicle.isGivingWay ? Math.max(gap, 0.1) : Infinity;
}
