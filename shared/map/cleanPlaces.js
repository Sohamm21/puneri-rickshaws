import { LITTER, STREET } from '../config.js';
import { CAMPUSES, SHOPS } from './fcRoadPlaces.js';
import { getPotholeDepth } from './potholes.js';
import { isInOpening } from './kerbs.js';
import { isOnBreaker } from './speedBreakers.js';

const GUTTER_WIDTH = 1.5;

// Whether a place beside FC Road belongs to a shop with a real name or a college gate. Those are
// always shown clean.
export function isCleanFront(side, distance) {
  const { shop: shopRoom, ownBuilding, gate: gateRoom } = LITTER.cleanFront;
  return (
    SHOPS.some(
      (shop) =>
        shop.side === side &&
        Math.abs(shop.distance - distance) <
          (shop.hasOwnBuilding ? ownBuilding : shopRoom)
    ) ||
    CAMPUSES.some(
      (campus) => campus.side === side && Math.abs(campus.gate - distance) < gateRoom
    )
  );
}

// Returns a function that says whether litter may lie at x, z.
export function createLitterRules(map) {
  const { road, kerbs, potholes, speedBreakers } = map;
  return function mayLieAt(x, z) {
    const { distance, offset } = road.nearest(x, z);
    const side = offset > 0 ? 'east' : 'west';
    const outward = Math.abs(offset);
    if (outward < LITTER.cleanDepth && isCleanFront(side, distance)) return false;
    const isBesideRoad =
      outward > STREET.roadHalfWidth - GUTTER_WIDTH &&
      outward < STREET.boundaryOffset + 1;
    if (isBesideRoad && isInOpening(kerbs.openings, side, distance, 0.3)) return false;
    return (
      !isOnBreaker(speedBreakers, x, z, LITTER.holeRoom) &&
      getPotholeDepth(potholes, x, z) === 0 &&
      kerbs.getGapToCorner(x, z) > LITTER.cornerRoom
    );
  };
}
