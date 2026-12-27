import { createRandom } from '../random.js';

const SEED = 1885;
// Metres that a new tree keeps from the ones beside it.
const LEAST_GAP = 10.5;
const STEP = 0.5;

// Finds places for more trees where the ones on one side of the road, given by their distances
// along it, leave so much room that the sky shows between their crowns.
export function findTreeGaps({ distances, from, to, isAllowed }) {
  const taken = [...distances];
  const added = [];
  for (let distance = from; distance < to; distance += STEP) {
    if (!isAllowed(distance)) continue;
    if (taken.some((other) => Math.abs(other - distance) < LEAST_GAP)) continue;
    taken.push(distance);
    added.push(distance);
  }
  return added;
}

// Gives each of those places a size and a variant, like the trees that were there already.
export function dressTrees(places) {
  const random = createRandom(SEED);
  return places.map((place) => ({ ...place, size: random(), variant: random() }));
}
