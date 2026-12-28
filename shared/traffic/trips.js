import { STREET, TRIPS } from '../config.js';
import { angleDifference, easeBetween, lerp } from '../math.js';
import { createTripPath } from './tripPath.js';

const { turn: TURN } = TRIPS;
// Metres between two places where roads are looked at.
const LOOK_STEP = 1;
const POINT_STEP = 1.5;
// How long the handles of the curve of a turn are, as a share of the way across it. This makes a quarter of
// a circle out of a right angle, and `UTURN` half of one.
const HANDLE = 0.39;
const UTURN_HANDLE = 0.62;
// Metres of road before and after a place where two roads carry on into each other.
const BLEND = 7;
// Metres that a vehicle turning round keeps from the end of the road.
const UTURN_ROOM = 16;
const CURVE_POINTS = 14;

// How the traffic uses one road of a trip.
function getUse({ kind }, direction) {
  const use = TRIPS.kinds[kind];
  const isWrongWay = Boolean(use.isOneWay) && direction < 0;
  return { ...use, ...(isWrongWay && TRIPS.wrongWay), isWrongWay };
}

// The place on a road as somebody sees it who drives along it in `direction`.
function placeOn({ path }, direction, along, offset) {
  const { x, z, yaw } = path.at(along, offset * direction);
  return { x, z, yaw: direction > 0 ? yaw : yaw + Math.PI };
}

// Where the middles of two roads meet, as { from, to } in metres along each of them. A trip that goes back
// on the same road turns round close to its end.
function findMeeting(first, second) {
  if (first.road === second.road) {
    const { length } = first.road.path;
    const along = first.direction > 0 ? length - UTURN_ROOM : UTURN_ROOM;
    return { from: along, to: along };
  }
  let best = { gap: Infinity };
  for (let from = 0; from <= first.road.path.length; from += LOOK_STEP) {
    const { x, z } = first.road.path.at(from);
    const { distance: to } = second.road.path.nearest(x, z);
    const place = second.road.path.at(to);
    const gap = Math.hypot(place.x - x, place.z - z);
    if (gap < best.gap - 0.01) best = { gap, from, to };
  }
  return best;
}

// The lane for a turn to `side`: the left one for -1, the right one for 1.
function getTurningLane({ lanes }, side) {
  return side < 0 ? Math.min(...lanes) : Math.max(...lanes);
}

// How two roads of a trip join: which `side` they turn to, or 0, and where the turn begins and ends.
function planTurn(leg, next) {
  const { from, to } = findMeeting(leg, next);
  const isUTurn = leg.road === next.road;
  const before = placeOn(leg.road, leg.direction, from - leg.direction * 8, 0);
  const after = placeOn(next.road, next.direction, to + next.direction * 8, 0);
  const angle = angleDifference(before.yaw, after.yaw);
  if (isUTurn) return { from, to, side: 1, isUTurn, before: 0, after: 0 };
  if (Math.abs(angle) < TURN.leastAngle) {
    return { from, to, side: 0, before: BLEND, after: BLEND };
  }
  // The kerb of a road that joins at a slant is further away.
  const slant = Math.max(0.6, Math.abs(Math.sin(angle)));
  return {
    from,
    to,
    side: angle > 0 ? -1 : 1,
    before: next.road.kerbHalfWidth / slant + TURN.margin,
    after: leg.road.kerbHalfWidth / slant + TURN.margin
  };
}

// The line of a turn between two places with a yaw, without its ends.
function drawCurve(start, end, isUTurn) {
  const handle =
    Math.hypot(end.x - start.x, end.z - start.z) * (isUTurn ? UTURN_HANDLE : HANDLE);
  const reach = ({ x, z, yaw }, metres) => ({
    x: x - Math.sin(yaw) * metres,
    z: z - Math.cos(yaw) * metres
  });
  const corners = [start, reach(start, handle), reach(end, -handle), end];
  return Array.from({ length: CURVE_POINTS - 1 }, (_, i) => {
    const share = (i + 1) / CURVE_POINTS;
    const rest = 1 - share;
    const weights = [rest ** 3, 3 * rest ** 2 * share, 3 * rest * share ** 2, share ** 3];
    const mix = (name) =>
      corners.reduce((sum, corner, j) => sum + corner[name] * weights[j], 0);
    return { x: mix('x'), z: mix('z') };
  });
}

// What a driver knows about the road, when the line of the trip is `middle` metres beside the middle of it.
// `narrow` says how far they have moved over for a turn, from 0 to 1.
function describeRoom(use, middle, narrow) {
  const limit = ([from, to], room) => [
    lerp(from - middle, -room, narrow),
    lerp(to - middle, room, narrow)
  ];
  const [from, to] = limit(use.room, TURN.room);
  const [passFrom, passTo] = limit(use.passing, TURN.room + 0.4);
  const lanes = narrow > 0.05 ? [0] : use.lanes.map((lane) => lane - middle);
  const { pace, isWrongWay } = use;
  return { from, to, passFrom, passTo, lanes, pace, isWrongWay };
}

// The points along one road of a trip, between the turn before it and the one after it.
function followRoad({ road, direction }, arrival, departure) {
  const use = getUse(road, direction);
  const start = arrival.to + direction * arrival.after;
  const length = (departure.from - direction * departure.before - start) * direction;
  if (length <= 0) throw new Error(`A trip has no room to turn on ${road.id}`);
  const middle = (Math.min(...use.lanes) + Math.max(...use.lanes)) / 2;
  const startLane = arrival.side === 0 ? middle : getTurningLane(use, arrival.side);
  const endLane = departure.side === 0 ? middle : getTurningLane(use, departure.side);
  // On a short road they go straight from one lane to the other.
  const share = Math.min(1, length / (TURN.spread + TURN.moveOver));
  const count = Math.max(2, Math.ceil(length / POINT_STEP));
  return Array.from({ length: count + 1 }, (_, i) => {
    const along = (i / count) * length;
    const left = length - along;
    const fromStart = 1 - easeBetween(0, TURN.spread * share, along);
    const toEnd = 1 - easeBetween(TURN.readyFrom * share, TURN.moveOver * share, left);
    const line = middle + fromStart * (startLane - middle) + toEnd * (endLane - middle);
    const narrow = Math.max(
      arrival.side === 0 ? 0 : fromStart,
      departure.side === 0 ? 0 : toEnd
    );
    const place = placeOn(road, direction, start + direction * along, line);
    return {
      x: place.x,
      z: place.z,
      yaw: place.yaw,
      room: describeRoom(use, line, narrow)
    };
  });
}

// The fastest that anybody can go at each sample of a trip, slowing down in time for every bend.
function limitSpeeds({ samples, step }) {
  for (const sample of samples) {
    const bend = Math.max(Math.abs(sample.bend), 1e-4);
    sample.limit = Math.max(TURN.slowest, Math.sqrt(TURN.cornering / bend));
  }
  // Twice round, because the last ones have to slow down for the first.
  for (let i = 2 * samples.length - 1; i > 0; i--) {
    const before = samples[(i - 1) % samples.length];
    const { limit } = samples[i % samples.length];
    before.limit = Math.min(
      before.limit,
      Math.sqrt(limit ** 2 + 2 * TURN.braking * step)
    );
  }
}

// Things that belong to the main road, by where a trip meets them. `isOver` leaves out what it goes past in
// the wrong direction.
function findOnTrip(path, things, road) {
  return things.flatMap((thing) => {
    const { x, z, yaw } = road.at(thing.distance);
    let best = { gap: Infinity };
    path.samples.forEach((sample, i) => {
      const gap = Math.hypot(sample.x - x, sample.z - z);
      if (gap < best.gap) best = { gap, i };
    });
    if (best.gap > 6) return [];
    const sample = path.samples[best.i];
    const isWrongWay = Math.cos(sample.yaw - yaw) < 0;
    return [{ ...thing, distance: best.i * path.step, isWrongWay }];
  });
}

// One trip from its `legs`, each { road, direction }: the closed path that it follows, with its `turns`, and
// the signals and speed breakers of the main road that it passes.
function createTrip(legs, { mainRoad, breakers }) {
  const turns = legs.map((leg, i) => planTurn(leg, legs[(i + 1) % legs.length]));
  const roads = legs.map((leg, i) => followRoad(leg, turns.at(i - 1), turns[i]));
  const points = [];
  const marks = [];
  roads.forEach((road, i) => {
    points.push(...road);
    const start = road.at(-1);
    const [end] = roads[(i + 1) % roads.length];
    const { side, isUTurn = false } = turns[i];
    const curve = drawCurve(start, end, isUTurn);
    points.push(
      ...curve.map((point, j) => ({
        ...point,
        yaw: 0,
        room: (j < curve.length / 2 ? start : end).room
      }))
    );
    if (side !== 0) marks.push({ side, start, end, middle: curve[curve.length >> 1] });
  });
  const path = createTripPath(points);
  limitSpeeds(path);
  const findDistance = ({ x, z }) => {
    let best = { gap: Infinity };
    path.samples.forEach((sample, i) => {
      const gap = Math.hypot(sample.x - x, sample.z - z);
      if (gap < best.gap) best = { gap, i };
    });
    return best.i * path.step;
  };
  path.turns = marks
    .map(({ side, start, end, middle }) => ({
      side,
      from: findDistance(start),
      to: findDistance(end),
      x: middle.x,
      z: middle.z
    }))
    .sort((a, b) => a.from - b.from);
  const signals = mainRoad.signals.map((distance, index) => ({ distance, index }));
  path.signals = findOnTrip(path, signals, mainRoad).filter(
    ({ isWrongWay }) => !isWrongWay
  );
  path.breakers = findOnTrip(path, breakers, mainRoad);
  return path;
}

// Works out the trips of a map from its list of { roads, fleet }, as { path, fleet }. `lanes` are the
// names of the lanes of the main road that a trip can use.
export function createTrips(
  definitions,
  { id, road, lanes, network, speedBreakers },
  names
) {
  const roads = new Map(network.routes.map((route) => [route.id, route]));
  // The main road has the name of its map in the list.
  const main = {
    id: 'the main road',
    kind: 'main',
    path: road,
    kerbHalfWidth: STREET.roadHalfWidth
  };
  for (const [name, distance] of Object.entries(names)) {
    const [lane] = [...lanes].sort(
      (a, b) => Math.abs(a.distance - distance) - Math.abs(b.distance - distance)
    );
    if (!lane) throw new Error(`No lane called ${name}`);
    roads.set(name, { ...lane, id: name, kind: 'lane' });
  }
  // The main road is called like its map.
  const findRoad = (name) => {
    const found = name === id ? main : roads.get(name);
    if (!found) throw new Error(`No road called ${name}`);
    return found;
  };
  const breakers = speedBreakers.filter(({ lane }) => lane === null);
  return definitions.map(({ roads: list, fleet }) => {
    const legs = list.map((entry) => ({
      road: findRoad(entry.slice(0, -1)),
      direction: entry.endsWith('-') ? -1 : 1
    }));
    return { path: createTrip(legs, { mainRoad: road, breakers }), fleet };
  });
}
