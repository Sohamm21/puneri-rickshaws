import { MATCH } from '../config.js';

// Notes for how long a rickshaw has stood still. Call the result every step with where it is, or null
// if nobody knows. It goes by places and not by the speed that a page claims.
export function createStopWatch() {
  let anchor = null;
  let time = 0;
  return function hasStopped(dt, place) {
    const { within, time: leastTime } = MATCH.stopped;
    const isStill =
      place && anchor && Math.hypot(place.x - anchor.x, place.z - anchor.z) <= within;
    if (!isStill) {
      anchor = place && { x: place.x, z: place.z };
      time = 0;
      return false;
    }
    time += dt;
    return time >= leastTime;
  };
}
