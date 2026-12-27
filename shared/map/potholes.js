import { POTHOLES, STREET } from '../config.js';
import { lerp } from '../math.js';
import { createRandom } from '../random.js';
import { createPotholeShape, getShapeDepth } from './potholeShape.js';

function pickBetween([least, most], random) {
  return lerp(least, most, random());
}

function createPothole(road, distance, random) {
  const offset = (random() * 2 - 1) * POTHOLES.maxOffset;
  const pothole = {
    distance,
    offset,
    ...road.at(distance, offset),
    halfWidth: pickBetween(POTHOLES.halfWidth, random),
    halfLength: pickBetween(POTHOLES.halfLength, random),
    depth: pickBetween(POTHOLES.depth, random),
    // Picks its kind and its ragged outline.
    shape: random()
  };
  return { ...pothole, form: createPotholeShape(pothole) };
}

function overlaps(first, second) {
  return (
    Math.abs(first.distance - second.distance) <
      first.halfLength + second.halfLength + 0.4 &&
    Math.abs(first.offset - second.offset) < first.halfWidth + second.halfWidth + 0.4
  );
}

// Potholes all along the road, a few together at uneven gaps. The same seed always gives the same
// ones, so every player meets them in the same places.
export function createPotholes(road, crossings, seed = POTHOLES.seed) {
  const random = createRandom(seed);
  const potholes = [];
  const isAllowed = (distance) =>
    crossings.every((crossing) => Math.abs(crossing - distance) > POTHOLES.crossingGap) &&
    Math.abs(distance - STREET.spawnDistance) > POTHOLES.spawnGap;

  let start = STREET.startDistance;
  while (start < STREET.endDistance) {
    const count = 1 + Math.floor(random() * POTHOLES.mostTogether);
    for (let i = 0; i < count; i++) {
      const pothole = createPothole(road, start + random() * 4, random);
      if (!isAllowed(pothole.distance)) continue;
      if (potholes.some((other) => overlaps(other, pothole))) continue;
      potholes.push(pothole);
    }
    start += pickBetween(POTHOLES.gap, random);
  }
  return potholes;
}

// How far below the road the bottom of a pothole is at a place. Zero outside all of them.
export function getPotholeDepth(potholes, x, z) {
  let deepest = 0;
  for (const pothole of potholes) {
    const dx = x - pothole.x;
    const dz = z - pothole.z;
    if (Math.abs(dx) > POTHOLES.furthestReach || Math.abs(dz) > POTHOLES.furthestReach) {
      continue;
    }
    const cos = Math.cos(pothole.yaw);
    const sin = Math.sin(pothole.yaw);
    const right = dx * cos - dz * sin;
    const back = dx * sin + dz * cos;
    deepest = Math.max(deepest, getShapeDepth(pothole, right, back));
  }
  return deepest;
}
