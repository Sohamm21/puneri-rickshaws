import * as THREE from 'three';
import { signedOffset } from '../../../shared/map/streetLayout.js';
import { createGoodluck } from './goodluck.js';
import { createHaldirams } from './haldirams.js';
import { createRoopali } from './roopali.js';
import { createVaishali, placeVaishaliHedges } from './vaishali.js';

// Famous places modelled on the real building, for the shops that have `hasOwnBuilding`. Most
// stand in front of the taller building behind them, but a model with `isWhole` replaces it.
const MODELS = {
  Vaishali: { create: createVaishali, placeHedges: placeVaishaliHedges, isWhole: true },
  'Hotel Roopali': { create: createRoopali },
  "Haldiram's": { create: createHaldirams },
  // Missing from the map data, so its spot is given here: the corner of its own lane.
  'Cafe Goodluck': { create: createGoodluck, spot: { distance: 140.2, offset: 11.6 } }
};

// Middle of the front of a building, turned to face the road.
function getPlace({ side, wallMiddle, yaw }, spot, road) {
  if (!spot) return { ...wallMiddle, yaw };
  const { x, z } = road.at(spot.distance, signedOffset(side, spot.offset));
  const { x: roadX, z: roadZ } = road.at(spot.distance);
  return { x, z, yaw: Math.atan2(roadX - x, roadZ - z) };
}

// Returns the models, the hedges that belong to them, and the plain buildings they replace.
export function createLandmarks(famousShops, road, leafTexture) {
  const group = new THREE.Group();
  const hedges = [];
  const replaced = [];
  for (const shop of famousShops) {
    if (!shop.hasOwnBuilding) continue;
    const { create, placeHedges, spot, isWhole } = MODELS[shop.name];
    const place = getPlace(shop, spot, road);
    group.add(create(place, leafTexture));
    if (placeHedges) hedges.push(...placeHedges(place));
    if (isWhole) replaced.push(shop.building);
  }
  return { group, hedges, replaced };
}
