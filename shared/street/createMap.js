import { STREET } from '../config.js';
import { createKerbs } from './kerbs.js';
import { createLanes } from './lanes.js';
import { createPotholes } from './potholes.js';
import { createRoadPath } from './roadPath.js';
import { getTarHeight } from './roadSurface.js';
import { createSpeedBreakers } from './speedBreakers.js';
import { createStreetLayout } from './streetLayout.js';

// What a map has if it says nothing about it.
const NO_PLACES = {
  shops: [],
  billboards: [],
  campuses: [],
  stallZones: [],
  hedgeZones: [],
  carZones: [],
  signals: [],
  streetNames: {},
  laneJoins: [],
  roadBreakers: [],
  laneBreakers: [],
  garbageHeaps: [],
  lanesWithHeap: [],
  patiWall: null
};

// Builds a whole street from the definition of a map, like the one in shared/maps/fcRoad. `road` also
// says where the playable part starts and ends, where the rickshaw begins and where signals stand.
export function createMap(definition) {
  const { id, name, start, end, spawn, data } = definition;
  const places = { ...NO_PLACES, ...definition.places };
  const road = {
    ...createRoadPath(data.centreline),
    start,
    end,
    spawn,
    signals: places.signals
  };
  const lanes = createLanes(data.sideStreets, road, data.buildings, places.laneJoins);
  const kerbs = createKerbs(road, lanes);
  const speedBreakers = createSpeedBreakers(road, lanes, places);
  const { crossings } = data;
  const layout = createStreetLayout({
    road,
    lanes,
    kerbs,
    speedBreakers,
    crossings,
    places
  });
  const potholes = createPotholes(road, crossings, speedBreakers);

  // Height of the ground, leaving out the potholes and speed breakers.
  function surfaceHeightAt(x, z) {
    const { distance, offset } = road.nearest(x, z);
    const outward = Math.abs(offset) - STREET.roadHalfWidth;
    if (outward < 0) return getTarHeight(offset, kerbs.getMouthShare(offset, distance));
    const laneGround = kerbs.getLaneGround(x, z);
    if (laneGround === 'tar') return 0;
    const isFootpath = outward < STREET.footpathWidth || laneGround === 'footpath';
    return isFootpath ? STREET.footpathHeight : 0;
  }

  return {
    ...data,
    id,
    name,
    places,
    road,
    lanes,
    kerbs,
    layout,
    potholes,
    speedBreakers,
    surfaceHeightAt
  };
}
