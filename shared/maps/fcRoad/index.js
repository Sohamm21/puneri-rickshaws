import data from './mapData.json' with { type: 'json' };
import { ROUTE_BUILDINGS, ROUTES } from './routes.js';
import { TRIP_LANES, TRIPS } from './trips.js';
import {
  BILLBOARDS,
  BUS_STOPS,
  CAMPUSES,
  CAR_ZONES,
  GARBAGE_HEAPS,
  HEDGE_ZONES,
  LANE_BREAKERS,
  LANE_JOINS,
  LANES_WITH_HEAP,
  PAAN_STALLS,
  PATI_WALL,
  ROAD_BREAKERS,
  SHOPS,
  SIGNAL_DISTANCES,
  STALL_ZONES,
  STREET_NAMES,
  TRAFFIC_LANES
} from './places.js';

// FC Road, as createMap.js needs it. Distances are in metres along the road.
export const FC_ROAD = {
  id: 'fcRoad',
  name: 'FC Road',
  // The playable part of the road, and where the rickshaw begins.
  start: 100,
  end: 775,
  spawn: 110,
  data,
  // Nothing of it is left beyond those two.
  hasDeadEnds: true,
  routes: ROUTES,
  routeBuildings: ROUTE_BUILDINGS,
  trips: TRIPS,
  tripLanes: TRIP_LANES,
  places: {
    shops: SHOPS,
    billboards: BILLBOARDS,
    campuses: CAMPUSES,
    stallZones: STALL_ZONES,
    paanStalls: PAAN_STALLS,
    busStops: BUS_STOPS,
    hedgeZones: HEDGE_ZONES,
    carZones: CAR_ZONES,
    signals: SIGNAL_DISTANCES,
    streetNames: STREET_NAMES,
    laneJoins: LANE_JOINS,
    trafficLanes: TRAFFIC_LANES,
    roadBreakers: ROAD_BREAKERS,
    laneBreakers: LANE_BREAKERS,
    garbageHeaps: GARBAGE_HEAPS,
    lanesWithHeap: LANES_WITH_HEAP,
    patiWall: PATI_WALL
  }
};
