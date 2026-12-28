import { STREET } from '../../../shared/config.js';

const CELL = 20;
// Metres between two places along a road where its cells are looked up, and the largest margin.
const STEP = 5;
const MOST_MARGIN = 10;

// Every road as { path, halfWidth, hasEnds }, where `hasEnds` says that there is none past its ends.
function listRoads({ road, lanes, network }) {
  return [
    { path: road, halfWidth: STREET.boundaryOffset, hasEnds: true },
    ...lanes.map(({ path, halfWidth }) => ({ path, halfWidth, hasEnds: false })),
    ...network.routes.map(({ path, halfWidth }) => ({ path, halfWidth, hasEnds: true }))
  ];
}

// Which roads are near each square of the map, so that the others need no exact look.
function createCells(roads) {
  const cells = new Map();
  for (const road of roads) {
    const reach = road.halfWidth + MOST_MARGIN + STEP;
    for (let along = 0; along < road.path.length + STEP; along += STEP) {
      const { x, z } = road.path.at(Math.min(along, road.path.length));
      for (let i = Math.floor((x - reach) / CELL); i * CELL <= x + reach; i++) {
        for (let j = Math.floor((z - reach) / CELL); j * CELL <= z + reach; j++) {
          const key = `${i},${j}`;
          if (!cells.has(key)) cells.set(key, new Set());
          cells.get(key).add(road);
        }
      }
    }
  }
  return cells;
}

const checksByMap = new WeakMap();

// Returns a function that says whether a place is on any road, or up to `margin` metres beside it,
// which can be 10 at most.
export function createRoadCheck(map) {
  if (checksByMap.has(map)) return checksByMap.get(map);
  const cells = createCells(listRoads(map));
  function isRoadNear(x, z, margin) {
    const roads = cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
    if (!roads) return false;
    for (const { path, halfWidth, hasEnds } of roads) {
      const { distance, offset } = path.nearest(x, z);
      const isBeyond = hasEnds && (distance <= 0 || distance >= path.length);
      if (!isBeyond && Math.abs(offset) < halfWidth + margin) return true;
    }
    return false;
  }
  checksByMap.set(map, isRoadNear);
  return isRoadNear;
}
