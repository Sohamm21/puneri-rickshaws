import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { createHoardingMaterial, createHoardingStrip } from './hoarding.js';

// Metres from the middle of the road to the last barricade, and about how far apart they are.
const LAST_OFFSET = 8;
const SPACING = 2.3;
// Tin sheets above each other, so that nobody looks over them.
const ROWS = [0, 1.85];

// The barricades across the dead ends of the main road.
export function placeRoadBlocks(road) {
  if (!road.hasDeadEnds) return [];
  const count = Math.round((LAST_OFFSET * 2) / SPACING);
  return [road.start, road.end].flatMap((distance) =>
    Array.from({ length: count + 1 }, (_, i) =>
      road.at(distance, -LAST_OFFSET + (i / count) * LAST_OFFSET * 2)
    )
  );
}

// The tin hoarding from wall to wall behind them, where the road is being dug up.
export function createRoadHoardings(road) {
  const group = new THREE.Group();
  if (!road.hasDeadEnds) return group;
  const material = createHoardingMaterial();
  const width = STREET.boundaryOffset + 0.3;
  for (const distance of [road.drawnFrom, road.drawnTo]) {
    const points = [-width, 0, width].map((offset) => {
      const { x, z } = road.at(distance, offset);
      return [x, z];
    });
    for (const bottom of ROWS)
      group.add(new THREE.Mesh(createHoardingStrip(points, bottom), material));
  }
  return group;
}
