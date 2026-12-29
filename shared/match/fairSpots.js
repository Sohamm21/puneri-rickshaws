import { DUEL } from '../config.js';
import { createRoadMetres } from './roadMetres.js';

// Returns a function that keeps the fairest of some spots of kerbSpots.js, given by their numbers: those that are about
// as far by road from both of two `places` { x, z }.
export function createFairSpots(map, spots) {
  const measureFrom = createRoadMetres(map);

  return function findFairest(numbers, places) {
    const measures = places.map(measureFrom);
    const getUnfairness = (i) => {
      const [one, other] = measures.map((getMetres) => getMetres(spots[i]));
      return Math.abs(one - other);
    };
    const sorted = numbers
      .map((i) => ({ i, unfairness: getUnfairness(i) }))
      .sort((one, other) => one.unfairness - other.unfairness);
    const fair = sorted.filter(({ unfairness }) => unfairness <= DUEL.fairGap);
    return (fair.length > 0 ? fair : sorted.slice(0, DUEL.fewest)).map(({ i }) => i);
  };
}
