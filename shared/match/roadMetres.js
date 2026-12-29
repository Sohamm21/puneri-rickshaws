import { createRouteFinder } from './routeFinder.js';

// Returns a function that measures from a place { x, z } anywhere on the map: it gives another one that tells how many
// metres of road lie between there and a spot of kerbSpots.js.
export function createRoadMetres(map) {
  const { locate, createGuide, getMetres } = createRouteFinder(map);

  return function measureFrom({ x, z }) {
    const [{ road, along }] = locate(x, z);
    const guide = createGuide(road, along);
    return (spot) => getMetres(spot.road, spot.distance, guide);
  };
}
