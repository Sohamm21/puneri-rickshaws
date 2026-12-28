import { PASSENGERS } from '../../shared/config.js';
import { getKilometres } from '../../shared/match/fares.js';
import { createRouteFinder } from './routeFinder.js';

// The main road is the first one of the route finder.
const MAIN_ROAD = 0;

// Says how to get to spots of kerbSpots.js along the roads of the map.
export function createWayFinder(map, spots) {
  const routeFinder = createRouteFinder(map);
  // The guides to all spots that somebody had to go to so far, by their numbers.
  const guides = new Map();

  function getGuide(index) {
    if (!guides.has(index)) {
      guides.set(index, routeFinder.createGuide(MAIN_ROAD, spots[index].distance));
    }
    return guides.get(index);
  }

  // The way from a driving state to where the passenger on board gets off, or null while nobody is on
  // board or no road leads there. `spot` is where it ends, `legs` are those of routeFinder.js,
  // `kilometres` are those of the game, and `isThere` says whether it is time to stop.
  function findWay(state, trip) {
    if (!trip) return null;
    const route = routeFinder.findRoute(state, getGuide(trip.to));
    if (!route) return null;
    const spot = spots[trip.to];
    return {
      spot,
      legs: route.legs,
      kilometres: getKilometres(route.metres),
      isThere: Math.hypot(spot.x - state.x, spot.z - state.z) <= PASSENGERS.dropReach
    };
  }

  return { findWay, getName: (index) => spots[index].name };
}
