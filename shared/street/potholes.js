import { POTHOLES } from '../config.js';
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

// The stretches of road without potholes, as { from, to } in order along the road: the start,
// crossings and speed breakers.
function getClearStretches(road, crossings, speedBreakers) {
  const around = (distance, room) => ({ from: distance - room, to: distance + room });
  return [
    around(road.spawn, POTHOLES.spawnGap),
    ...crossings.map((crossing) => around(crossing, POTHOLES.crossingGap)),
    ...speedBreakers
      .filter(({ lane }) => lane === null)
      .map(({ distance, halfLength }) =>
        around(distance, halfLength + POTHOLES.breakerGap)
      )
  ].sort((first, second) => first.from - second.from);
}

// The first place at or after `distance` that is outside the clear stretches.
function movePast(clearStretches, distance) {
  return clearStretches.reduce(
    (place, { from, to }) => (place > from && place < to ? to : place),
    distance
  );
}

// Potholes all along the road, a few together at uneven gaps. The same seed always gives the same
// ones, so every player meets them in the same places.
export function createPotholes(road, crossings, speedBreakers, seed = POTHOLES.seed) {
  const random = createRandom(seed);
  const potholes = [];
  const clearStretches = getClearStretches(road, crossings, speedBreakers);

  let start = road.start;
  while (start < road.end) {
    const count = 1 + Math.floor(random() * POTHOLES.mostTogether);
    for (let i = 0; i < count; i++) {
      const distance = movePast(clearStretches, start + random() * 4);
      const pothole = createPothole(road, distance, random);
      if (distance > road.end) continue;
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
