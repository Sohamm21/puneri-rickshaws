import { ACCIDENT, TRAFFIC_SHARING } from '../config.js';
import { getPlayerSize } from '../playerSize.js';

const { crash: CRASH } = TRAFFIC_SHARING;

// Metres between two places on the map.
function getApart(first, second) {
  return Math.hypot(first.x - second.x, first.z - second.z);
}

// Whether a player can have crashed with this vehicle. `player` is where the server last knew them,
// `claimed` where they say it happened, and `place` where the vehicle is. All three may be a moment
// apart, because of the line.
export function canHaveCrashed(vehicle, { place, player, claimed }) {
  if (vehicle.isAway || vehicle.crash?.age < ACCIDENT.pause) return false;
  const touching = vehicle.halfLength + getPlayerSize(player).halfLength;
  return (
    getApart(player, claimed) <= CRASH.slack &&
    getApart(place, claimed) <= touching + CRASH.slack
  );
}

// Allows only a few accidents in a short time. Call the result with the time in seconds, each time
// that a player says they had one.
export function createAccidentLimit({ mostInLimitTime, limitTime }) {
  let recent = [];
  return function isAllowed(now) {
    recent = recent.filter((time) => now - time < limitTime);
    if (recent.length >= mostInLimitTime) return false;
    recent.push(now);
    return true;
  };
}
