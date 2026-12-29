import { BIKE } from '../../shared/config.js';
import {
  angleDifference,
  clamp,
  easeBetween,
  lerp,
  smoothingFactor
} from '../../shared/math.js';

const { downTime, remount: REMOUNT } = BIKE.fall;
const SIDES = [-1, 1];

// A point `right` and `back` of a place { x, z, yaw }, in the world.
export function fromPlace({ x, z, yaw }, { right, back }) {
  return {
    x: x + right * Math.cos(yaw) + back * Math.sin(yaw),
    z: z - right * Math.sin(yaw) + back * Math.cos(yaw)
  };
}

// How far a point of the world is to the right of a place and behind it.
export function toPlace({ x, z, yaw }, point) {
  const across = point.x - x;
  const along = point.z - z;
  return {
    right: across * Math.cos(yaw) - along * Math.sin(yaw),
    back: across * Math.sin(yaw) + along * Math.cos(yaw)
  };
}

const measure = (from, to) => Math.hypot(to.right - from.right, to.back - from.back);
const blendPoints = (from, to, share) => ({
  right: lerp(from.right, to.right, share),
  back: lerp(from.back, to.back, share)
});

// Where he is after `share` of the way from `start` to `goal`, both seen from the bike. He goes round
// an end of the bike if he would have to climb over it.
export function followWay(start, goal, share) {
  const { corner } = REMOUNT;
  const isAcross = Math.sign(start.right) !== Math.sign(goal.right);
  const isAtEnd =
    Math.abs(start.back) > corner.back && Math.abs(start.right) < corner.right;
  if (!isAcross && !isAtEnd) return blendPoints(start, goal, share);
  const bend = {
    right: Math.sign(goal.right) * corner.right,
    back: (start.back > 0 ? 1 : -1) * corner.back
  };
  const first = measure(start, bend);
  const second = measure(bend, goal);
  const gone = share * (first + second);
  return gone < first
    ? blendPoints(start, bend, gone / first)
    : blendPoints(bend, goal, second === 0 ? 1 : (gone - first) / second);
}

// The way back of a rider who came off: he lies there, gets up, runs to the bike, picks it up and
// climbs on, always within the time that the bike is down. It knows places and times only.
// `getFreeWay` is that of thrownRiders.js.
export function createRemount({ getFreeWay }) {
  let riseAt;
  let start;
  let side;
  let place;
  let speed;

  // He has just come off.
  function reset() {
    riseAt = null;
    start = null;
    side = 0;
    place = null;
    speed = 0;
  }

  // The side of the bike to climb on from: the one he is on, unless there is no room to stand.
  function chooseSide(bike) {
    const own = toPlace(bike, start).right < 0 ? -1 : 1;
    const hasRoom = (candidate) => {
      const direction = {
        x: candidate * Math.cos(bike.yaw),
        z: -candidate * Math.sin(bike.yaw)
      };
      const from = { x: bike.x, y: bike.y + REMOUNT.roomHeight, z: bike.z };
      return getFreeWay(from, direction, REMOUNT.aside.lying) >= REMOUNT.aside.lying;
    };
    return hasRoom(own) || !hasRoom(-own) ? own : -own;
  }

  // Where he stands to pick the bike up. He steps in as it rises.
  function getGoal({ lie }) {
    const { upright, lying } = REMOUNT.aside;
    const share = Math.max(0, lie * side);
    return { right: side * lerp(upright, lying, share), back: REMOUNT.behind };
  }

  // Goes on to `time` seconds after the fall. `body` { x, z, yaw, isStill } is how he lies, and `bike`
  // { x, y, z, yaw, lie } where it is now. Returns the shares of what he has done: `risen`, `gone` and
  // `mounted`, his `side` of the bike, and once he is on his feet the `place` where he stands.
  function update(time, body, bike, dt) {
    const { lie: lying, riseTime, departShare, arriveAt, mountTime } = REMOUNT;
    const isRested = body.isStill && time >= lying.least;
    if (riseAt === null && (isRested || time >= lying.most)) riseAt = time;
    const risen = riseAt === null ? 0 : clamp((time - riseAt) / riseTime, 0, 1);
    if (risen >= departShare) {
      if (!start) {
        const feet = fromPlace(body, { right: 0, back: -REMOUNT.feetAhead });
        start = { ...feet, yaw: body.yaw, at: time };
        place = start;
        side = chooseSide(bike);
      }
      walk(time, bike, dt, arriveAt);
    }
    return {
      risen,
      gone: start ? clamp((time - start.at) / (arriveAt - start.at), 0, 1) : 0,
      mounted: clamp((time - downTime + mountTime) / mountTime, 0, 1),
      side,
      speed,
      place
    };
  }

  // Moves him along the way to the bike, which may still be sliding.
  function walk(time, bike, dt, arriveAt) {
    const share = clamp((time - start.at) / (arriveAt - start.at), 0, 1);
    // Off quickly, and only a little slower at both ends.
    const gone = (share + easeBetween(0, 1, share)) / 2;
    const next = fromPlace(bike, followWay(toPlace(bike, start), getGoal(bike), gone));
    const step = { x: next.x - place.x, z: next.z - place.z };
    if (dt > 0) speed = Math.hypot(step.x, step.z) / dt;
    const toBike = bike.yaw + side * REMOUNT.facing * Math.abs(bike.lie);
    const isWalking = share < REMOUNT.turnShare && speed > REMOUNT.leastSpeed;
    const wanted = isWalking ? Math.atan2(-step.x, -step.z) : toBike;
    const turn =
      angleDifference(place.yaw, wanted) * smoothingFactor(REMOUNT.turnRate, dt);
    place = { ...next, yaw: place.yaw + turn };
  }

  reset();
  return { reset, update };
}

// Feet that stay where they are put down, and step after the body one at a time.
export function createSteps(numbers = REMOUNT.steps) {
  let feet = null;
  let before = null;

  const getHome = (place, side) =>
    fromPlace(place, { right: side * numbers.apart, back: 0 });

  // Puts both feet down at `places` { -1, 1 } of the world.
  function reset(places) {
    feet = SIDES.map((side) => ({ side, yaw: 0, ...places[side], from: null, share: 0 }));
    before = null;
  }

  // Puts the foot of one side down at a `place` { x, z, yaw }, even in the middle of a step.
  function put(side, place) {
    Object.assign(
      feet.find((foot) => foot.side === side),
      place,
      { from: null, share: 0 }
    );
  }

  // Lifts the foot that is furthest from where it should be.
  function startStep(homes) {
    if (feet.some(({ from }) => from)) return;
    const [next] = feet
      .map((foot, i) => ({
        foot,
        off: Math.hypot(homes[i].x - foot.x, homes[i].z - foot.z)
      }))
      .sort((one, other) => other.off - one.off);
    if (next.off < numbers.threshold) return;
    next.foot.from = { x: next.foot.x, z: next.foot.z, yaw: next.foot.yaw };
    next.foot.share = 0;
  }

  // Follows a body at `place` { x, z, yaw }. Returns both feet as { side, x, z, yaw, lift }, with
  // `lift` from 0 to 1.
  function update(place, dt) {
    before ??= place;
    const speed =
      dt > 0
        ? { x: (place.x - before.x) / dt, z: (place.z - before.z) / dt }
        : { x: 0, z: 0 };
    before = place;
    const homes = feet.map(({ side }) => getHome(place, side));
    startStep(homes);
    for (const [i, foot] of feet.entries()) {
      if (!foot.from) continue;
      foot.share = Math.min(1, foot.share + dt / numbers.time);
      // It lands ahead of the body, which has gone past it when the next step is over.
      const ahead = numbers.time * (1.5 - foot.share);
      const target = { x: homes[i].x + speed.x * ahead, z: homes[i].z + speed.z * ahead };
      const share = easeBetween(0, 1, foot.share);
      foot.x = lerp(foot.from.x, target.x, share);
      foot.z = lerp(foot.from.z, target.z, share);
      foot.yaw = foot.from.yaw + angleDifference(foot.from.yaw, place.yaw) * share;
      if (foot.share === 1) foot.from = null;
    }
    return feet.map(({ side, x, z, yaw, from, share }) => ({
      side,
      x,
      z,
      yaw,
      lift: from ? Math.sin(share * Math.PI) : 0
    }));
  }

  return { reset, put, update };
}
