import { ROUTES, STREET } from '../config.js';
import { cutData, cutPlaces } from './cutRoad.js';
import { createKerbs } from './kerbs.js';
import { createLanes, isNearLane, openLanes } from './lanes.js';
import { easeBetween } from '../math.js';
import { createRouteLayout } from './routeLayout.js';
import { createRoutes } from './routes.js';
import { createPotholes } from './potholes.js';
import { createRoadPath } from './roadPath.js';
import { getTarHeight } from './roadSurface.js';
import { createSpeedBreakers } from './speedBreakers.js';
import { createStreetLayout } from './streetLayout.js';
import { createTrips } from '../traffic/trips.js';

// What a map has if it says nothing about it.
const NO_PLACES = {
  shops: [],
  billboards: [],
  campuses: [],
  stallZones: [],
  paanStalls: [],
  busStops: [],
  hedgeZones: [],
  carZones: [],
  signals: [],
  streetNames: {},
  laneJoins: [],
  trafficLanes: [],
  roadBreakers: [],
  laneBreakers: [],
  garbageHeaps: [],
  lanesWithHeap: [],
  patiWall: null
};

// What stands beside the main road and has to go where a route joins it.
const MOVED_BY_ROUTES = [
  'trees',
  'lamps',
  'stalls',
  'paanStalls',
  'busStops',
  'parkedScooters',
  'parkedCars',
  'hedges',
  'cornerPosts'
];

// How far the main road is drawn, and how much of its height is left somewhere along it. It carries on
// into the haze, but not at an end that is open, where a route begins at the height of the ground, nor at a
// dead end.
function describeEnds(length, { start, end, openEnds = {}, hasDeadEnds = false }) {
  const { endRamp } = ROUTES;
  if (hasDeadEnds) {
    return {
      openEnds: { start: false, end: false },
      hasDeadEnds,
      drawnFrom: start - STREET.deadEnd,
      drawnTo: end + STREET.deadEnd,
      getHeightShare: () => 1
    };
  }
  return {
    openEnds: { start: false, end: false, ...openEnds },
    drawnFrom: openEnds.start ? 0 : -STREET.overrun,
    drawnTo: openEnds.end ? length : length + STREET.overrun,
    getHeightShare(distance) {
      const fromStart = openEnds.start ? easeBetween(0, endRamp, distance) : 1;
      const fromEnd = openEnds.end ? easeBetween(length, length - endRamp, distance) : 1;
      return Math.min(fromStart, fromEnd);
    }
  };
}

// Whether a place is on the main road itself, up to `width` metres from its middle.
function isOnMainRoad(road, x, z, width) {
  const { distance, offset } = road.nearest(x, z);
  return distance > 0 && distance < road.length && Math.abs(offset) < width;
}

// Whether a building leaves the routes free.
function isOffNetwork({ isNearRoute }, outline) {
  return outline.every(([x, z], i) => {
    const [nextX, nextZ] = outline[(i + 1) % outline.length];
    const count = Math.ceil(Math.hypot(nextX - x, nextZ - z) / 2) || 1;
    return Array.from({ length: count }, (_, j) => j / count).every(
      (share) => !isNearRoute(x + (nextX - x) * share, z + (nextZ - z) * share, -0.5)
    );
  });
}

// Builds a whole street from the definition of a map, like the one in shared/maps/fcRoad. `road` also
// says where the playable part starts and ends, where the rickshaw begins and where signals stand.
export function createMap(definition) {
  const { id, name, start, end, spawn } = definition;
  const { routes = [], routeBuildings = [] } = definition;
  const { trips = [], tripLanes = {} } = definition;
  const path = createRoadPath(definition.data.centreline);
  const ends = describeEnds(path.length, definition);
  const range = { from: ends.drawnFrom, to: ends.drawnTo };
  const data = ends.hasDeadEnds ? cutData(definition.data, range) : definition.data;
  const wholePlaces = { ...NO_PLACES, ...definition.places };
  const places = ends.hasDeadEnds
    ? cutPlaces(wholePlaces, data.sideStreets, range)
    : wholePlaces;
  const road = {
    ...path,
    start,
    end,
    spawn,
    signals: places.signals,
    ...ends
  };
  const closedLanes = createLanes(data.sideStreets, road, data.buildings, places);
  const network = createRoutes(routes, (x, z, part) => {
    const width = part === 'tar' ? STREET.roadHalfWidth : STREET.boundaryOffset;
    return isOnMainRoad(road, x, z, width) || isNearLane(closedLanes, x, z, 0);
  });
  const lanes = openLanes(closedLanes, road, (x, z) => network.isNearRoute(x, z));
  const isOffRoutes = ({ x, z }) => !network.isNearRoute(x, z, 1);
  const kerbs = createKerbs(road, lanes);
  const speedBreakers = createSpeedBreakers(road, lanes, places);
  const { crossings } = data;
  const wholeLayout = createStreetLayout({
    road,
    lanes,
    kerbs,
    speedBreakers,
    crossings,
    places
  });
  // Nothing stands or parks in the way of a road that joins.
  const layout = { ...wholeLayout };
  for (const kind of MOVED_BY_ROUTES) layout[kind] = layout[kind].filter(isOffRoutes);
  if (road.hasDeadEnds) {
    const isLeft = ({ distance }) =>
      distance === undefined || (distance > range.from && distance < range.to);
    for (const kind of MOVED_BY_ROUTES) layout[kind] = layout[kind].filter(isLeft);
  }
  const routeLayout = createRouteLayout(network, { road, lanes });
  for (const [kind, things] of Object.entries(routeLayout)) layout[kind].push(...things);
  const potholes = createPotholes(road, crossings, speedBreakers);

  // Height of the ground, leaving out the potholes and speed breakers.
  function surfaceHeightAt(x, z) {
    const { distance, offset } = road.nearest(x, z);
    const outward = Math.abs(offset) - STREET.roadHalfWidth;
    const routeGround = network.getRouteGround(x, z);
    // Past an open end there is only what the routes have.
    const isBeyond = distance <= road.drawnFrom || distance >= road.drawnTo;
    if (outward < 0 && !isBeyond) {
      const height = getTarHeight(offset, kerbs.getMouthShare(offset, distance));
      return height * road.getHeightShare(distance);
    }
    if (routeGround === 'tar') return 0;
    const laneGround = kerbs.getLaneGround(x, z);
    if (laneGround === 'tar') return 0;
    const isFootpath =
      (outward < STREET.footpathWidth && !isBeyond) ||
      laneGround === 'footpath' ||
      routeGround === 'footpath';
    return isFootpath ? STREET.footpathHeight : 0;
  }

  return {
    ...data,
    buildings: data.buildings.filter(({ outline }) => isOffNetwork(network, outline)),
    routeBuildings,
    network,
    id,
    name,
    places,
    road,
    lanes,
    kerbs,
    layout,
    // Where an auto fills up its gutka, as { x, z, yaw, side, distance } of the middle of each stall. `yaw` is
    // that of the road beside it.
    paanStalls: layout.paanStalls,
    potholes,
    speedBreakers,
    trips: createTrips(
      trips,
      { id, road, lanes, network, speedBreakers, busStops: places.busStops },
      tripLanes
    ),
    surfaceHeightAt
  };
}
