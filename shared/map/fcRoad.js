import { STREET } from '../config.js';
import map from './fcRoad.json' with { type: 'json' };
import { createKerbs } from './kerbs.js';
import { createLanes } from './lanes.js';
import { createPotholes } from './potholes.js';
import { createRoadPath } from './roadPath.js';
import { getTarHeight } from './roadSurface.js';
import { createSpeedBreakers } from './speedBreakers.js';
import { createStreetLayout } from './streetLayout.js';

export function loadFcRoad() {
  const road = createRoadPath(map.centreline);
  const lanes = createLanes(map.sideStreets, road, map.buildings);
  const kerbs = createKerbs(road, lanes);
  const speedBreakers = createSpeedBreakers(road, lanes);
  const layout = createStreetLayout(map, road, lanes, speedBreakers, kerbs);
  const potholes = createPotholes(road, map.crossings);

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

  return { ...map, road, lanes, kerbs, layout, potholes, speedBreakers, surfaceHeightAt };
}
