import { ACCIDENT, BIKE, PLAYER_CRASH } from './config.js';
import { judgeHit, getHitChange } from './bikeFall.js';
import { clamp } from './math.js';
import { getWaysOut } from './street/footprint.js';
import { getDirections, getTouchPoint, getTurn } from './traffic/impact.js';
import { getBelievedSpeed, getVehicleNumbers } from './vehicles.js';

// How the pages and the server tell each other about a crash: whole numbers, in thousandths.
const STEPS = 1000;
const COUNT = 3;

const dot = (first, second) => first.x * second.x + first.z * second.z;

// The velocity { x, z } of somebody who drives straight on in this driving state.
export function getStateVelocity({ yaw, speed }) {
  const { forward } = getDirections(yaw);
  return { x: forward.x * speed, z: forward.z * speed };
}

// The share of the speed between two players that the first one gives way to, as each drives one of vehicles.js. The
// heavier one gives way less.
export function getMassShare(own, other) {
  const [ownMass, otherMass] = [own, other].map((id) => getVehicleNumbers(id).mass);
  return otherMass / (ownMass + otherMass);
}

// How much a crash pushes the one that `away` leads out of the other, as { x, z } in metres a second.
function getPush({ closing, away }, own, other) {
  const change = closing * (1 + ACCIDENT.rebound) * getMassShare(own, other);
  return { x: away.x * change, z: away.z * change };
}

// What a crash does to one of the two: the `push` that changes its velocity, the `turn` in radians a second and the
// `hardness` from 0 to 1. `own` and `other` are what the two drive, of shared/vehicles.js.
export function feelCrash({ closing, away, turn }, own, other) {
  return {
    closing,
    away,
    hardness: clamp(closing / ACCIDENT.hardestClosing, 0, 1),
    push: getPush({ closing, away }, own, other),
    turn
  };
}

// The direction { x, z } out of the second one in which the first one ran into it, for two who touch as in judgeCrash.
// At speed they are deep inside each other when it is noticed, so the shortest way out may lead past a narrow bike that
// was hit head-on. The side that they came through last is the one that they hit. Null if no side was reached just now.
export function getMeetingSide(first, second) {
  const velocity = {
    x: first.velocity.x - second.velocity.x,
    z: first.velocity.z - second.velocity.z
  };
  let latest = null;
  for (const { x, z, depth } of getWaysOut(first, second)) {
    const closing = -dot(velocity, { x, z });
    if (closing <= 0) continue;
    const since = depth / closing;
    if (since > PLAYER_CRASH.noticeTime) continue;
    if (!latest || since < latest.since) latest = { x, z, since };
  }
  return latest && { x: latest.x, z: latest.z };
}

// Decides whether two players who touch have crashed. Both are { x, z, yaw, halfWidth, halfLength } with their
// `velocity` { x, z } and the `vehicle` they drive. `away` { x, z } leads the first one out of the second. Returns null for a light touch, or what
// happens to each as { closing, away, turn } for feelCrash.
export function judgeCrash(first, second, away) {
  const closing = dot(second.velocity, away) - dot(first.velocity, away);
  if (closing < PLAYER_CRASH.leastClosing) return null;
  const point = getTouchPoint(first, second);
  const describe = (one, other, direction) => {
    const push = getPush({ closing, away: direction }, one.vehicle, other.vehicle);
    const turn = getTurn(one, push, point, ACCIDENT.rickshaw);
    return { closing, away: direction, turn };
  };
  return {
    first: describe(first, second, { x: away.x, z: away.z }),
    second: describe(second, first, { x: -away.x, z: -away.z })
  };
}

// Whether a crash with an `other` vehicle knocks over a bike that faces `yaw`. `away` leads the bike out of it.
export function fellsBike({ closing, away }, yaw, other = 'auto') {
  const otherMass = getVehicleNumbers(other).mass;
  const change = getHitChange({ closing, away, otherMass });
  return judgeHit(change, yaw, BIKE.fall).result === 'fall';
}

// Whether a crash fells the bike of `one`, and it was the `other` one who drove into it. Both are as in judgeCrash.
export function isFelledBy({ closing, away }, one, other) {
  if (one.vehicle !== 'bike') return false;
  if (-dot(one.velocity, away) >= closing * PLAYER_CRASH.agree.ownShare) return false;
  return fellsBike({ closing, away }, one.yaw, other.vehicle);
}

// The velocity { x, z } of `one` after a crash with `other`, both { vehicle, velocity, yaw }. `away` leads `one` out.
// An auto that knocks a bike down loses most of its speed instead of being pushed, so ramming is never free.
export function getVelocityAfter({ closing, away }, one, other) {
  const { velocity } = one;
  const isAtFault = -dot(velocity, away) > closing / 2;
  const forOther = { closing, away: { x: -away.x, z: -away.z } };
  const isRamming = one.vehicle === 'auto' && other.vehicle === 'bike' && isAtFault;
  if (isRamming && fellsBike(forOther, other.yaw)) {
    const { ramSpeedLeft } = PLAYER_CRASH;
    return { x: velocity.x * ramSpeedLeft, z: velocity.z * ramSpeedLeft };
  }
  const push = getPush({ closing, away }, one.vehicle, other.vehicle);
  return { x: velocity.x + push.x, z: velocity.z + push.z };
}

// The velocities { first, second } of two after they ran into each other, for a page that only watches them, with the ids
// of those who go down as `felled`. Null if they have not. Both are as in judgeCrash.
export function guessCrash(first, second) {
  const away = getMeetingSide(first, second);
  const crash = away && judgeCrash(first, second, away);
  if (!crash) return null;
  return {
    first: getVelocityAfter(crash.first, first, second),
    second: getVelocityAfter(crash.second, second, first),
    felled: [
      isFelledBy(crash.first, first, second) && first.id,
      isFelledBy(crash.second, second, first) && second.id
    ].filter((id) => id !== false)
  };
}

// The message for what a crash does to one of the two.
export function packPlayerCrash({ closing, away, turn }) {
  const angle = Math.atan2(away.z, away.x);
  return [closing, angle, turn].map((number) => Math.round(number * STEPS));
}

// Reads such a message from anybody. Returns null if it makes no sense.
export function readPlayerCrash(message) {
  if (!Array.isArray(message) || message.length !== COUNT) return null;
  if (!message.every(Number.isInteger)) return null;
  const [closing, angle, turn] = message.map((step) => step / STEPS);
  const { hardestTurn } = ACCIDENT.rickshaw;
  return {
    closing,
    away: { x: Math.cos(angle), z: Math.sin(angle) },
    turn: clamp(turn, -hardestTurn, hardestTurn)
  };
}

// Cuts a claimed crash down to what two players can have had, or returns null if they cannot have met. Both are driving
// states as the server knows them, with their `vehicle`, which may be a moment old.
export function checkPlayerCrash(crash, first, second) {
  const { slack, speedSlack, leastClosing } = PLAYER_CRASH;
  const apart = Math.hypot(first.x - second.x, first.z - second.z);
  if (apart > first.halfLength + second.halfLength + slack) return null;
  const possible = [first, second].reduce(
    (sum, { speed, vehicle }) =>
      sum + Math.min(Math.abs(speed), getBelievedSpeed(vehicle)),
    speedSlack
  );
  const closing = Math.min(crash.closing, possible);
  return closing < leastClosing ? null : { ...crash, closing };
}
