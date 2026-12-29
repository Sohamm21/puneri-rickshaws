import { MOVES, ROOM, STREET } from './config.js';
import { unpackMove } from './moves.js';
import { isNearLane } from './street/lanes.js';
import { DEFAULT_VEHICLE, getBelievedSpeed } from './vehicles.js';

// Whether a rickshaw can be here at all: on the main road, in one of its lanes
// or on one of the roads around it.
export function isOnStreet({ road, lanes, network }, x, z) {
  const margin = MOVES.streetMargin;
  const { offset } = road.nearest(x, z);
  if (Math.abs(offset) <= STREET.boundaryOffset + margin) return true;
  return isNearLane(lanes, x, z, margin) || network.isNearRoute(x, z, margin);
}

// Judges the moves of one driver of this `vehicle`, who starts at `startTime`. Nobody gets further than the time
// that has passed allows. Unused time is kept, because moves that were held up arrive all at once,
// but no more of it than one bad moment on the line.
export function createTravelCheck(map, startTime, vehicle = DEFAULT_VEHICLE) {
  const fastest = getBelievedSpeed(vehicle);
  let lastTime = startTime;
  let metresLeft = 0;

  // Whether somebody can have got from one place to the other by now. Both are whole numbers of
  // moves.js, and `now` is in seconds on the clock of the server.
  function accept(from, to, now) {
    const silence = Math.min(now - lastTime, ROOM.reconnectTime);
    lastTime = now;
    // Whoever lost the connection drives on meanwhile, so a long silence counts in full.
    const most = Math.max(silence, MOVES.lagTime) * fastest;
    metresLeft = Math.min(metresLeft + silence * fastest, most);
    const [before, after] = [unpackMove(from), unpackMove(to)];
    const metres = Math.hypot(after.x - before.x, after.z - before.z);
    if (metres > metresLeft || !isOnStreet(map, after.x, after.z)) return false;
    metresLeft -= metres;
    return true;
  }

  return { accept };
}
