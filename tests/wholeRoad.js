import { FC_ROAD } from '../shared/maps/fcRoad/index.js';
import { createMap } from '../shared/street/createMap.js';

// FC Road before it was cut off at Shirole Road, for tests that need a long road with many people and
// vehicles, or one that has traffic beyond its ends.
export const loadWholeRoad = () =>
  createMap({ ...FC_ROAD, end: 942, hasDeadEnds: false, routes: [], trips: [] });
