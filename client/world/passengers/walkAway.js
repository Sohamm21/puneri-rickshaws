import { PASSENGERS, PEOPLE } from '../../../shared/config.js';
import { moveTowards } from '../../../shared/math.js';
import { turnTowards } from '../../../shared/people/bodyMotion.js';
import { findRoadAt } from '../../../shared/street/roadAt.js';

const { walkAway: WALK } = PASSENGERS;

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

// Walks along `points` from `place` { x, z, yaw }. `update` returns where they are now, how fast they
// go, and whether they `isLeaving`: on the footpath and far enough to fade away.
export function createWalkAway(points, place) {
  let { x, z, yaw } = place;
  let speed = 0;
  let next = 0;

  function update(dt) {
    const isAt = ({ x: pointX, z: pointZ }) =>
      Math.hypot(pointX - x, pointZ - z) < WALK.closeEnough;
    while (next < points.length && isAt(points[next])) next++;
    const target = points[next];
    const wantedYaw = target ? Math.atan2(x - target.x, z - target.z) : yaw;
    yaw = turnTowards(yaw, wantedYaw, WALK.turnRate, dt);
    // Turns round on the spot first instead of walking in a circle.
    const facing = Math.max(0, Math.cos(wantedYaw - yaw));
    const wanted = target ? WALK.speed * facing ** 2 : 0;
    speed = moveTowards(speed, wanted, PEOPLE.acceleration * dt);
    x -= Math.sin(yaw) * speed * dt;
    z -= Math.cos(yaw) * speed * dt;
    return { x, z, yaw, speed, isLeaving: next >= points.length - 1 };
  }

  return { update };
}
