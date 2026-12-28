import * as THREE from 'three';
import { signedOffset } from '../../../shared/street/streetLayout.js';

// Middle of the front of a building, turned to face the road.
function getPlace({ side, wallMiddle, yaw }, spot, road) {
  if (!spot) return { ...wallMiddle, yaw };
  const { x, z } = road.at(spot.distance, signedOffset(side, spot.offset));
  const { x: roadX, z: roadZ } = road.at(spot.distance);
  return { x, z, yaw: Math.atan2(roadX - x, roadZ - z) };
}

// Famous places modelled on the real building, for the shops that have `hasOwnBuilding`. `models`
// describes them by name, as in client/maps. Most stand in front of the taller building behind them,
// but one with `isWhole` replaces it, and one with a `spot` is missing from the map data.
// Returns the models, the hedges that belong to them, and the plain buildings they replace.
export function createLandmarks(famousShops, models, road, leafTexture) {
  const group = new THREE.Group();
  const hedges = [];
  const replaced = [];
  for (const shop of famousShops) {
    if (!shop.hasOwnBuilding) continue;
    const { create, placeHedges, spot, isWhole } = models[shop.name];
    const place = getPlace(shop, spot, road);
    group.add(create(place, leafTexture));
    if (placeHedges) hedges.push(...placeHedges(place));
    if (isWhole) replaced.push(shop.building);
  }
  return { group, hedges, replaced };
}
