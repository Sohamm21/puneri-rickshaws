import { PASSENGERS, PEOPLE } from '../../../shared/config.js';
import { clamp, moveTowards } from '../../../shared/math.js';
import { turnTowards } from '../../../shared/people/bodyMotion.js';
import { shoveOut } from '../../../shared/people/shoveOut.js';
import { findRoadAt } from '../../../shared/street/roadAt.js';
import { HEDGE_LENGTH } from '../../../shared/street/streetLayout.js';
import {
  findClearPlace,
  getFootprint,
  isThrough,
  planWay
} from '../../bike/walkRound.js';

const { walkAway: WALK, spots: SPOTS } = PASSENGERS;

// How much room there is between parked vehicles to step through at `distance` along the road, in
// metres. Below 0 something is in the way.
function getRoom({ road, layout }, side, distance) {
  const nearestTo = (vehicles, reach) =>
    vehicles.reduce((least, { x, z }) => {
      const place = road.nearest(x, z);
      if (Math.sign(place.offset) !== side) return least;
      return Math.min(least, Math.abs(place.distance - distance) - reach);
    }, Infinity);
  const { scooter, car } = WALK.parkedReach;
  return Math.min(
    nearestTo(layout.parkedScooters, scooter),
    nearestTo(layout.parkedCars, car)
  );
}

// The way of somebody who fell off at `from` { x, z } to the nearest footpath and along it, away from
// the bike at `bike`, as points { x, z }. The last part of it is for fading away.
export function findWayOff(map, from, bike) {
  const { layout } = map;
  const { path: road, kerbHalfWidth: kerb } = findRoadAt(map, from);
  const lane = road === map.road ? PEOPLE.northLane : kerb + WALK.lane;
  const { distance, offset } = road.nearest(from.x, from.z);
  const side = offset < 0 ? -1 : 1;
  const ahead = distance < road.nearest(bike.x, bike.z).distance ? -1 : 1;
  const isNear = ({ x, z }) => Math.hypot(x - from.x, z - from.z) < WALK.search * 2;
  const near = {
    road,
    layout: {
      parkedScooters: layout.parkedScooters.filter(isNear),
      parkedCars: layout.parkedCars.filter(isNear)
    }
  };
  let through = distance;
  const points = [];
  if (Math.abs(offset) < Math.min(lane, kerb + WALK.footpathFrom)) {
    let most = -Infinity;
    for (let along = 1; along <= WALK.search && most < WALK.enoughRoom; along += 0.5) {
      const room = getRoom(near, side, distance + ahead * along);
      if (room <= most) continue;
      most = room;
      through = distance + ahead * along;
    }
    const beforeParked = Math.min(Math.abs(offset), kerb - WALK.beforeParked);
    points.push(road.at(through, side * beforeParked));
  }
  for (const along of [0.5, WALK.along, WALK.along + WALK.fading]) {
    points.push(road.at(through + ahead * along, side * lane));
  }
  return points.map(({ x, z }) => ({ x, z }));
}

// The stretch of footpath on one side of a road around `distance`, as its first and last metre.
function findStretch({ path, kerbs }, side, distance) {
  if (!kerbs) return [path.start + SPOTS.endRoom, path.end - SPOTS.endRoom];
  const { endRoom } = WALK.fromKerb;
  const kerb = kerbs.find(
    (one) => one.side === side && one.from <= distance && one.to >= distance
  );
  return kerb ? [kerb.from + endRoom, kerb.to - endRoom] : [distance, distance];
}

// The way home of somebody who stands at the kerb at `from` { x, z } and has waited for too long, as points { x, z }:
// back to the footpath and along it, or along a hedge in between until there is a gap. The last part is for fading away.
export function findWayHome(map, from, random = Math.random) {
  const { layout } = map;
  const found = findRoadAt(map, from);
  const { path: road, kerbHalfWidth } = found;
  const isMain = road === map.road;
  const lane = isMain ? PEOPLE.northLane : kerbHalfWidth + WALK.lane;
  const { distance, offset } = road.nearest(from.x, from.z);
  const side = offset < 0 ? -1 : 1;
  const [first, last] = findStretch(found, side, distance);
  const { along, gapStep } = WALK.fromKerb;
  const at = (metres, across) => {
    const { x, z } = road.at(metres, side * across);
    return { x, z };
  };

  const sideName = side < 0 ? 'west' : 'east';
  const hedges = isMain ? layout.hedges.filter((hedge) => hedge.side === sideName) : [];
  const isHedged = (metres) =>
    hedges.some(
      (hedge) =>
        Math.abs(hedge.distance - metres) < HEDGE_LENGTH / 2 + WALK.parkedReach.scooter
    );
  // Metres to the next gap in this direction, or Infinity if something is parked before it or it is too far.
  const findGap = (ahead) => {
    for (let metres = 0; metres <= along; metres += gapStep) {
      const there = distance + ahead * metres;
      if (!isHedged(there)) return metres;
      if (getRoom({ road, layout }, side, there) < 0) return Infinity;
    }
    return Infinity;
  };

  const ways = (random() < 0.5 ? [1, -1] : [-1, 1]).map((ahead) => {
    const room = Math.max(0, ahead > 0 ? last - distance : distance - first);
    return { ahead, gap: findGap(ahead), length: Math.min(along, room) };
  });
  // The nearer gap, or else the longer way.
  const [{ ahead, gap, length }] = ways.sort(
    (one, other) =>
      (one.gap === other.gap ? 0 : one.gap - other.gap) || other.length - one.length
  );
  const isOpen = gap !== Infinity;
  const through = isOpen ? distance + ahead * gap : distance;
  const across = isOpen ? lane : Math.abs(offset);
  const end = distance + ahead * Math.max(length, isOpen ? gap : 0);
  const fading = clamp(
    end - ahead * WALK.fading,
    Math.min(through, end),
    Math.max(through, end)
  );
  return [
    ...(isOpen && gap > 0 ? [at(through, Math.abs(offset))] : []),
    ...(isOpen ? [at(through, lane)] : []),
    at(fading, across),
    at(end, across)
  ];
}

// Walks along `points` from `place` { x, z, yaw }. `update` returns where they are now, how fast they
// go, and whether they `isLeaving`: on the footpath and far enough to fade away. They keep out of the `vehicles` of
// players near by, each { x, z, yaw, speed, halfWidth, halfLength }.
export function createWalkAway(points, place) {
  let { x, z, yaw } = place;
  let speed = 0;
  let next = 0;

  // Whether a vehicle that drives is right in front of them, on the way to `stop`.
  function hasToStop(stop, driving) {
    const away = Math.hypot(stop.x - x, stop.z - z);
    const share = Math.min(1, WALK.vehicles.lookAhead / Math.max(away, 0.001));
    const ahead = { x: x + (stop.x - x) * share, z: z + (stop.z - z) * share };
    return driving.some((box) => isThrough({ x, z }, ahead, box));
  }

  function update(dt, vehicles = []) {
    const isStanding = (vehicle) => Math.abs(vehicle.speed) < WALK.vehicles.standing;
    const standing = vehicles.filter(isStanding);
    const driving = vehicles.filter((vehicle) => !isStanding(vehicle));
    const isAt = ({ x: pointX, z: pointZ }) =>
      Math.hypot(pointX - x, pointZ - z) < WALK.closeEnough;
    while (next < points.length && isAt(findClearPlace(points[next], standing))) next++;
    const target =
      next < points.length
        ? planWay({ x, z }, findClearPlace(points[next], standing), standing).stop
        : null;
    const wantedYaw = target ? Math.atan2(x - target.x, z - target.z) : yaw;
    yaw = turnTowards(yaw, wantedYaw, WALK.turnRate, dt);
    // Turns round on the spot first instead of walking in a circle.
    const facing = Math.max(0, Math.cos(wantedYaw - yaw));
    const canWalk = target && !hasToStop(target, driving);
    const wanted = canWalk ? WALK.speed * facing ** 2 : 0;
    speed = moveTowards(speed, wanted, PEOPLE.acceleration * dt);
    x -= Math.sin(yaw) * speed * dt;
    z -= Math.cos(yaw) * speed * dt;
    const place = { x, z };
    shoveOut(place, vehicles, { getFootprint, speed: WALK.vehicles.asideSpeed }, dt);
    ({ x, z } = place);
    return { x, z, yaw, speed, isLeaving: next >= points.length - 1 };
  }

  return { update };
}
