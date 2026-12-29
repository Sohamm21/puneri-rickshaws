import { PASSENGERS } from '../../../shared/config.js';
import {
  angleDifference,
  clamp,
  easeBetween,
  lerp,
  smoothingFactor
} from '../../../shared/math.js';
import { fromPlace, toPlace } from '../../bike/remount.js';
import { findRoadAt } from '../../../shared/street/roadAt.js';

const { boarding: BOARDING } = PASSENGERS;

// Where a passenger is while they get on and off, without any drawing. A `vehicle` is where it is
// drawn, as { x, z, yaw, speed }, and a `door` { right, back } where they stand beside it.

const measure = (from, to) => Math.hypot(to.right - from.right, to.back - from.back);

// The points beside a vehicle on the way from `start` to its `door` on the left, all seen from the
// vehicle. Somebody on its other side goes round behind it.
export function findWayIn(start, door) {
  const { side, back } = BOARDING.corner;
  if (start.right <= door.right) return [start, door];
  if (start.right < -door.right && Math.abs(start.back) > back) {
    return [start, { right: -side, back: Math.sign(start.back) * back }, door];
  }
  return [start, { right: side, back }, { right: -side, back }, door];
}

const getLength = (points) =>
  points.slice(1).reduce((sum, point, i) => sum + measure(points[i], point), 0);

// The point at `share` of the length of a way.
function followPoints(points, share) {
  let left = share * getLength(points);
  for (let i = 1; i < points.length; i++) {
    const length = measure(points[i - 1], points[i]);
    if (left <= length && length > 0) {
      const part = left / length;
      return {
        right: lerp(points[i - 1].right, points[i].right, part),
        back: lerp(points[i - 1].back, points[i].back, part)
      };
    }
    left -= length;
  }
  return points.at(-1);
}

// How much faster somebody moves once the vehicle does, eased so that nothing jerks.
function createHurry() {
  let hurry = 0;
  return {
    update({ speed }, dt) {
      const wanted = Math.abs(speed) > BOARDING.movingFrom ? 1 : 0;
      // Whoever has started to hurry goes on with it.
      hurry +=
        (Math.max(wanted, hurry) - hurry) * smoothingFactor(BOARDING.hurryRate, dt);
      return hurry;
    }
  };
}

// Somebody who gets on from `from` { x, z, yaw }. They walk to the `door` and turn by `facing` radians
// to the left of where the vehicle points, and then climb. `update` returns their `phase`, 'walk',
// 'climb' or 'seated', how far they have `climbed` from 0 to 1, how much they `hurry`, and the `place`
// where they walk with their `speed`. `pace` has the times of PASSENGERS.boarding, or those of a quicker vehicle.
export function createBoarding(from, door, facing, pace = BOARDING) {
  const hurrying = createHurry();
  let walked = 0;
  let climbed = 0;
  let walkTime = null;
  let place = { ...from };
  let speed = 0;

  // Moves them along the way to a vehicle that may be driving off already.
  function walk(vehicle, step, dt) {
    const way = findWayIn(toPlace(vehicle, from), door);
    if (walkTime === null) {
      const { least, most, fastest } = pace.walk;
      const length = getLength(way);
      walkTime = Math.max(clamp(length / pace.walk.speed, least, most), length / fastest);
    }
    walked = Math.min(1, walked + step / walkTime);
    // Off quickly, and only a little slower at both ends.
    const next = fromPlace(
      vehicle,
      followPoints(way, (walked + easeBetween(0, 1, walked)) / 2)
    );
    const move = { x: next.x - place.x, z: next.z - place.z };
    if (dt > 0) speed = Math.hypot(move.x, move.z) / dt;
    const isTurning = walked > BOARDING.turnShare || speed < 0.3;
    const wanted = isTurning ? vehicle.yaw + facing : Math.atan2(-move.x, -move.z);
    const turn = angleDifference(place.yaw, wanted);
    place = { ...next, yaw: place.yaw + turn * smoothingFactor(BOARDING.turnRate, dt) };
  }

  function update(vehicle, dt) {
    const hurry = hurrying.update(vehicle, dt);
    const step = dt * lerp(1, BOARDING.hurriedRate, hurry);
    if (walked < 1) {
      walk(vehicle, step, dt);
    } else {
      climbed = Math.min(1, climbed + step / pace.climbTime);
    }
    const phase = climbed === 1 ? 'seated' : climbed > 0 ? 'climb' : 'walk';
    return { phase, climbed, hurry, place, speed };
  }

  return { update };
}

// Somebody who gets off. They stay seated while the vehicle is too fast, but not for ever. `update`
// returns their `phase`, 'wait', 'leave' or 'done', how far they have `left` the seat from 0 to 1, how
// much they `hurry`, and once their feet are on the ground the `frame` { x, z, yaw } where they go on,
// whatever the vehicle does. Before that `frame` is null, and they move along with it. `outAt` is the
// share when a foot touches the ground, and `pace` is that of createBoarding.
export function createAlighting({ isCancelled, outAt, pace = BOARDING }) {
  const hurrying = createHurry();
  const rate = isCancelled ? BOARDING.cancelledRate : 1;
  let waited = 0;
  let left = 0;
  let frame = null;
  let gliding = 0;

  function update(vehicle, dt) {
    const isTooFast = Math.abs(vehicle.speed) > BOARDING.offBelow;
    if (left === 0 && isTooFast && waited < BOARDING.longestWait) {
      waited += dt;
      return { phase: 'wait', left, hurry: 0, frame };
    }
    const hurry = hurrying.update(vehicle, dt);
    left = Math.min(
      1,
      left + (dt * lerp(rate, BOARDING.hurriedRate, hurry)) / pace.leaveTime
    );
    if (frame) {
      // Whoever hops off runs out the speed that they had.
      gliding =
        Math.sign(gliding) * Math.max(0, Math.abs(gliding) - BOARDING.slowing * dt);
      frame = { ...frame, ...fromPlace(frame, { right: 0, back: -gliding * dt }) };
    } else if (left >= outAt) {
      const { x, z, yaw, speed } = vehicle;
      frame = { x, z, yaw };
      gliding = Math.abs(speed) > BOARDING.movingFrom ? speed : 0;
    }
    return { phase: left === 1 && gliding === 0 ? 'done' : 'leave', left, hurry, frame };
  }

  return { update };
}

// The points { x, z } round the back of a vehicle for somebody at its left door whose footpath is on the
// other side, or none.
export function findWayRound(map, vehicle) {
  const { path } = findRoadAt(map, vehicle);
  const { side, back } = BOARDING.corner;
  const offsetAt = (right) => {
    const { x, z } = fromPlace(vehicle, { right, back: 0 });
    return Math.abs(path.nearest(x, z).offset);
  };
  if (offsetAt(-side) >= offsetAt(side)) return [];
  return [-side, side].map((right) => fromPlace(vehicle, { right, back }));
}
