import { STREET } from '../config.js';
import map from './fcRoad.json' with { type: 'json' };
import { createLanes } from './lanes.js';
import { createRoadPath } from './roadPath.js';
import { createStreetLayout } from './streetLayout.js';

export function loadFcRoad() {
  const road = createRoadPath(map.centreline);
  const lanes = createLanes(map.sideStreets, road, map.buildings);
  const layout = createStreetLayout(map, road, lanes);

  function surfaceHeightAt(x, z) {
    const { distance, offset } = road.nearest(x, z);
    const outward = Math.abs(offset) - STREET.roadHalfWidth;
    if (outward < 0 || outward > STREET.footpathWidth) return 0;
    const openings = layout.openings[offset > 0 ? 'east' : 'west'];
    const isOpening = openings.some(({ from, to }) => distance > from && distance < to);
    return isOpening ? 0 : STREET.footpathHeight;
  }

  return { ...map, road, lanes, layout, surfaceHeightAt };
}
