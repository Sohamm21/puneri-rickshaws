import { createRouteFinder } from './routeFinder.js';

// Returns a function that tells how many metres of road lie between two spots of kerbSpots.js.
export function createTripMetres(map) {
  const routeFinder = createRouteFinder(map);
  // The guides to all spots that were asked for so far.
  const guides = new Map();

  return function getTripMetres(from, to) {
    // No way round is shorter than straight along the same road.
    if (from.road === to.road) return Math.abs(to.distance - from.distance);
    if (!guides.has(to)) guides.set(to, routeFinder.createGuide(to.road, to.distance));
    return routeFinder.getMetres(from.road, from.distance, guides.get(to));
  };
}
