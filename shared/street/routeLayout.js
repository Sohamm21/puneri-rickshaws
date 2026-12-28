import { ROUTE_LAYOUT, STREET } from '../config.js';
import { lerp } from '../math.js';
import { createRandom } from '../random.js';
import { parkCars } from './carParking.js';
import { isNearLane } from './lanes.js';
import { isAtGate } from './routeLandmarks.js';
import { parkScooters } from './scooterParking.js';

const { junctionRoom: JUNCTION_ROOM, parking: PARKING } = ROUTE_LAYOUT;
// Metres between a tree and a lamp post along the kerb.
const TREE_FROM_LAMP = 2.5;
// Metres beside a gate without trees, so that what is behind it can be seen.
const TREE_FROM_GATE = 5;
// How often another place is tried for a row of vehicles before it is left out.
const ROW_TRIES = 12;

// The parts { side, from, to } of the kerbs of a route that are far enough from every junction.
function findQuietKerbs({ kerbs }) {
  return kerbs
    .map(({ side, from, to }) => ({
      side,
      from: from + JUNCTION_ROOM,
      to: to - JUNCTION_ROOM
    }))
    .filter(({ from, to }) => to > from);
}

// Everything faces the road that it stands beside, so the ones on the right are turned round.
function placeBesideKerb({ id, path, kerbHalfWidth }, side, along, fromKerb) {
  const { x, z, yaw } = path.at(along, side * (kerbHalfWidth + fromKerb));
  return { x, z, yaw: side > 0 ? yaw + Math.PI : yaw, routeId: id };
}

// Lamps on the left and on the right in turn. A gap is measured from one to the next on the same side
// where both sides have their own.
function placeLamps(route, quietKerbs, { lampsOnBothSides }, random) {
  const { lampGap, lampFromKerb } = ROUTE_LAYOUT;
  const step = lampsOnBothSides ? 0.5 : 1;
  const lamps = [];
  let side = random() < 0.5 ? -1 : 1;
  let along = JUNCTION_ROOM + random() * 8;
  while (along < route.path.length) {
    const fitsOn = (wanted) =>
      quietKerbs.some(
        (kerb) => kerb.side === wanted && along > kerb.from && along < kerb.to
      );
    const chosen = [side, -side].find(fitsOn);
    if (chosen) {
      const place = placeBesideKerb(route, chosen, along, lampFromKerb);
      lamps.push({ ...place, variant: random() });
    }
    side = -side;
    along += lerp(...lampGap, random()) * step;
  }
  return lamps;
}

// Trees at uneven gaps along both kerbs, but not right beside a lamp.
function placeTrees(route, quietKerbs, { treeGap, treeScale, treeFromKerb }, lamps) {
  const random = createRandom(ROUTE_LAYOUT.seed + route.path.length);
  const trees = [];
  for (const { side, from, to } of quietKerbs) {
    let along = from + random() * treeGap[0];
    while (along < to) {
      const place = placeBesideKerb(route, side, along, treeFromKerb);
      const scale = lerp(...treeScale, random());
      const tree = { ...place, scale, variant: random() };
      const isAtLamp = lamps.some(
        ({ x, z }) => Math.hypot(x - tree.x, z - tree.z) < TREE_FROM_LAMP
      );
      const isInView = isAtGate(route, side, along, TREE_FROM_GATE);
      if (!isAtLamp && !isInView) trees.push(tree);
      along += lerp(...treeGap, random());
    }
  }
  return trees;
}

// Finds a stretch of kerb { side, from, to } for each of `count` rows, shared out evenly. On a road that is
// too narrow for vehicles on both sides, no two rows are opposite each other.
function findRows(route, quietKerbs, { within, count, length, taken, random }) {
  const { path, kerbHalfWidth } = route;
  const [first, last] = within.map((share) => share * path.length);
  const kerbs = quietKerbs
    .map(({ side, from, to }) => ({
      side,
      from: Math.max(from, first),
      to: Math.min(to, last) - length
    }))
    .filter(({ from, to }) => to > from);
  const total = kerbs.reduce((sum, { from, to }) => sum + to - from, 0);
  const fitsBothSides = 2 * (kerbHalfWidth - PARKING.depth) >= PARKING.freeWidth;

  // Finds the place that is so many metres along all of the kerbs together.
  function findAt(metres) {
    let left = metres;
    for (const { side, from, to } of kerbs) {
      if (left < to - from) return { side, from: from + left, to: from + left + length };
      left -= to - from;
    }
    return null;
  }

  const rows = [];
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < ROW_TRIES; tries++) {
      const row = findAt(((i + random()) / count) * total);
      const isTaken = [...taken, ...rows].some(
        ({ side, from, to }) =>
          (side === row?.side || !fitsBothSides) &&
          row?.from < to + PARKING.rowGap &&
          row?.to > from - PARKING.rowGap
      );
      if (!row || isTaken) continue;
      rows.push(row);
      break;
    }
  }
  return rows;
}

// Rows of vehicles on the tar along the kerb. Roads without enough room to drive past have none.
function parkVehicles(route, quietKerbs, plan, random, isFree) {
  const { path, kerbHalfWidth, id } = route;
  const parked = { scooters: [], cars: [] };
  if (2 * kerbHalfWidth - PARKING.depth < PARKING.freeWidth) return parked;
  const taken = [];
  for (const [kind, park] of [
    ['cars', parkCars],
    ['scooters', parkScooters]
  ]) {
    const { rowLength, fromKerb } = PARKING[kind];
    const rows = findRows(route, quietKerbs, {
      within: plan.parkedWithin,
      count: plan.rows[kind],
      length: rowLength,
      taken,
      random
    });
    taken.push(...rows);
    for (const { side, from, to } of rows) {
      const offset = side * (kerbHalfWidth - fromKerb);
      const row = park({ placeAt: path.at, from, to, offset, random, isFree });
      // Distances and sides are only for the main road.
      parked[kind].push(
        ...row.map((vehicle) => ({
          ...vehicle,
          distance: undefined,
          side: undefined,
          routeId: id
        }))
      );
    }
  }
  return parked;
}

// Where trees, lamps and parked vehicles stand along the roads around the main road. They join the
// lists of the same name in `map.layout`, so that they are drawn and can be hit like all the others.
// They have a `routeId` instead of a side and a distance on the main road, and their yaw already turns
// them towards their own road.
export function createRouteLayout({ routes }, { road, lanes }) {
  const layout = { trees: [], lamps: [], parkedScooters: [], parkedCars: [] };
  routes.forEach((route, i) => {
    const random = createRandom(ROUTE_LAYOUT.seed + i);
    const plan = { ...ROUTE_LAYOUT.kinds[route.kind], ...route.things };
    const others = routes.filter((other) => other !== route);

    // Two roads that meet at a sharp angle are still close to each other far from the junction.
    const isFree = ({ x, z }) => {
      const { distance, offset } = road.nearest(x, z);
      const isOnMain = distance > 0 && distance < road.length;
      if (isOnMain && Math.abs(offset) < STREET.boundaryOffset + 1) return false;
      if (isNearLane(lanes, x, z, 1)) return false;
      return others.every(({ path, halfWidth }) => {
        const place = path.nearest(x, z);
        const isPast = place.distance <= 0 || place.distance >= path.length;
        return isPast || Math.abs(place.offset) > halfWidth + 1;
      });
    };

    const quietKerbs = findQuietKerbs(route);
    const lamps = placeLamps(route, quietKerbs, plan, random).filter(isFree);
    const parked = parkVehicles(route, quietKerbs, plan, random, isFree);
    layout.lamps.push(...lamps);
    layout.trees.push(...placeTrees(route, quietKerbs, plan, lamps).filter(isFree));
    layout.parkedScooters.push(...parked.scooters);
    layout.parkedCars.push(...parked.cars);
  });
  return layout;
}
