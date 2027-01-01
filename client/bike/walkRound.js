import { angleDifference, clamp, smoothingFactor } from '../../shared/math.js';
import { shoveOut } from '../../shared/people/shoveOut.js';
import { getPushOut, isInside } from '../../shared/street/footprint.js';
import { fromPlace, toPlace } from './remount.js';

// The ground that somebody on his feet covers.
export const STANDING_FOOTPRINT = { halfWidth: 0.3, halfLength: 0.3 };
// Metres a second at which he makes up for the longer way, and the fastest if there is little time left.
const HURRY = 5;
const FASTEST = 12;
// He jumps aside, this fast, from a vehicle that drives into him.
const DODGE_SPEED = 6;
// Slower than this, in metres a second, a vehicle stands. He only goes round those: the corner of one that drives would
// lead him along with it.
const STANDING_SPEED = 1.5;
// Seconds that he lets a vehicle pass that drove into him, unless he would then need more than this share of his fastest
// run to get to the bike in time.
const WAIT_TIME = 0.12;
const HASTE = 0.5;
// How far from a vehicle he goes round its corners, and how close to one he counts as being there.
const CORNER_GAP = 0.45;
const AT_CORNER = 0.01;
// How far from it he can still walk straight past.
const PASSING_GAP = 0.25;
// Metres between two places on a straight way that are looked at.
const LOOK_STEP = 0.2;
// How quickly he turns, and how far off he may still look when he is back on his way.
const TURN_RATE = 13;
const SAME_YAW = 0.05;

const measure = (from, to) => Math.hypot(to.x - from.x, to.z - from.z);
export const getFootprint = ({ x, z }) => ({ x, z, yaw: 0, ...STANDING_FOOTPRINT });
const widen = (box, gap) => ({
  ...box,
  halfWidth: box.halfWidth + gap,
  halfLength: box.halfLength + gap
});

// Whether the straight way between two places leads through a vehicle.
export function isThrough(from, to, box) {
  const count = Math.ceil(measure(from, to) / LOOK_STEP);
  for (let i = 1; i < count; i++) {
    const share = i / count;
    const point = {
      x: from.x + (to.x - from.x) * share,
      z: from.z + (to.z - from.z) * share
    };
    if (isInside(point, box)) return true;
  }
  return false;
}

// The shortest way from `at` to `goal` round the vehicle `wide`, by those of its `corners` that he has not been at yet:
// where to go first, and the `length` of all of it. Null if there is none.
function findWay(at, goal, wide, corners) {
  if (!isThrough(at, goal, wide)) return { stop: goal, length: measure(at, goal) };
  let best = null;
  for (const corner of corners) {
    const first = measure(at, corner);
    if (first < AT_CORNER || isThrough(at, corner, wide)) continue;
    const others = corners.filter((other) => other !== corner);
    const rest = findWay(corner, goal, wide, others);
    if (rest && (!best || first + rest.length < best.length))
      best = { stop: corner, length: first + rest.length };
  }
  return best;
}

// The place nearest to `goal` where somebody can stand beside the vehicles `boxes`.
export function findClearPlace({ x, z }, boxes) {
  const place = { x, z };
  for (const box of boxes) {
    const out = getPushOut(getFootprint(place), box);
    if (!out) continue;
    place.x += out.x * out.depth;
    place.z += out.z * out.depth;
  }
  return place;
}

// Where to go first on the way from `at` to `goal`, round the first of the vehicles `boxes` in the way, as `stop`, and the
// `length` of all of it.
export function planWay(at, goal, boxes) {
  const straight = { stop: goal, length: measure(at, goal) };
  const box = boxes.find((one) => isThrough(at, goal, widen(one, PASSING_GAP)));
  if (!box) return straight;
  const { halfWidth, halfLength } = widen(box, CORNER_GAP);
  const corners = [-halfWidth, halfWidth].flatMap((right) =>
    [-halfLength, halfLength].map((back) => fromPlace(box, { right, back }))
  );
  return findWay(at, goal, widen(box, PASSING_GAP), corners) ?? straight;
}

// Lets somebody at `place` whom a fast vehicle has shoved jump to the side of it that is nearer.
function dodge(place, boxes, dt) {
  const box = boxes
    .map((one) => ({ one, away: measure(place, one) }))
    .sort((one, other) => one.away - other.away)[0].one;
  const { right } = toPlace(box, place);
  const step = { right: Math.sign(right || 1) * DODGE_SPEED * dt, back: 0 };
  Object.assign(place, fromPlace({ ...place, yaw: box.yaw }, step));
}

// Keeps somebody who walks out of vehicles: he goes round them, and steps aside if one drives into him.
// `getFreeWay` is that of thrownRiders.js.
export function createWalkRound({ getFreeWay, room }) {
  let at = null;
  let isAside = false;
  let boxesBefore = [];
  let waitFor = 0;

  // Forgets where he was, for the next walk.
  function reset() {
    at = null;
    isAside = false;
    boxesBefore = [];
    waitFor = 0;
  }

  // Call once per frame with the `place` { x, z, yaw } and `speed` of where he would be without vehicles, `height` for how
  // high up he needs room, the `timeLeft` to get there and the `boxes` of vehicles near by. Returns where he is and how fast, and how far `off` that is.
  function update({ place, speed }, { height, timeLeft, boxes }, dt) {
    if (dt <= 0 || (boxes.length === 0 && !isAside)) {
      if (!isAside) at = place;
      return { place: at, speed, off: measure(at, place) };
    }
    const before = at ?? place;
    const goal = findClearPlace(place, boxes);
    const standing = boxes.filter((box) =>
      boxesBefore.some((earlier) => measure(earlier, box) < STANDING_SPEED * dt)
    );
    boxesBefore = boxes.map(({ x, z }) => ({ x, z }));
    const { stop, length } = planWay(before, goal, standing);
    const hurry = clamp(length / Math.max(timeLeft, dt), HURRY, FASTEST);
    const left = measure(before, stop);
    waitFor = Math.max(0, waitFor - dt);
    const step = waitFor > 0 ? 0 : Math.min(left, Math.max(speed, hurry) * dt);
    const share = left > 0 ? step / left : 0;
    const next = {
      x: before.x + (stop.x - before.x) * share,
      z: before.z + (stop.z - before.z) * share
    };
    const hasRoom = (way, distance) => {
      const reach = distance + room;
      return getFreeWay({ x: next.x, y: height, z: next.z }, way, reach) >= reach;
    };
    let isShoved = false;
    const onShove = () => {
      isShoved = true;
    };
    shoveOut(next, boxes, { getFootprint, hasRoom, onShove }, dt);
    if (isShoved && standing.length < boxes.length) {
      dodge(next, boxes, dt);
      if (length < timeLeft * FASTEST * HASTE) waitFor = WAIT_TIME;
    }
    const off = measure(next, place);
    const moved = measure(before, next) / dt;
    // On his way he looks where that leads, and beside it to where he walks.
    const isOnWay = off < 0.001;
    const wanted =
      isOnWay || moved < 1 ? place.yaw : Math.atan2(before.x - next.x, before.z - next.z);
    const turn = angleDifference(before.yaw, wanted) * smoothingFactor(TURN_RATE, dt);
    isAside =
      !isOnWay || (isAside && Math.abs(angleDifference(before.yaw, wanted)) > SAME_YAW);
    at = isAside ? { ...next, yaw: before.yaw + turn } : place;
    return { place: at, speed: isAside ? moved : speed, off };
  }

  return { reset, update };
}
