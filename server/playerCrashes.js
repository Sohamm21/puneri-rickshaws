import { ACCIDENT, PLAYER_CRASH } from '../shared/config.js';
import { unpackPlayer } from '../shared/moves.js';
import {
  checkPlayerCrash,
  feelCrash,
  packPlayerCrash,
  readPlayerCrash
} from '../shared/playerCrash.js';

// Whether the passengers of the two mind this crash, and notes it. `one` and `other` are their driving states. It takes
// some speed that the server knows of, and it counts once for the two, so nobody can wear down the passenger of a rival.
function isMinded(first, second, [one, other], now) {
  const speed = Math.abs(one.speed) + Math.abs(other.speed);
  if (speed < PLAYER_CRASH.leastClosing) return false;
  const last = first.driver.mindedCrashes.get(second.id) ?? -Infinity;
  if (now - last < PLAYER_CRASH.moodPause) return false;
  first.driver.mindedCrashes.set(second.id, now);
  second.driver.mindedCrashes.set(first.id, now);
  return true;
}

// Checks a crash with another player that the page of `first` claims, and lets the passengers of both feel it. Both are
// those of getParts in MatchRoom.js. Returns the numbers for the page of the other one, or null if it is not believed.
export function letPlayersCrash(first, second, message, now) {
  if (!first.driver || !second.driver) return null;
  // Usually both pages notice the same crash, and it counts once. That is no reason to believe them less, so it does
  // not use up the limit.
  if (now - (first.driver.playerCrashes.get(second.id) ?? -Infinity) < ACCIDENT.pause)
    return null;
  if (!first.driver.canCrashWithPlayer(now)) return null;
  const claim = readPlayerCrash(message);
  if (!claim) return null;
  const [one, other] = [first, second].map(({ player }) => ({
    ...unpackPlayer(player),
    vehicle: player.vehicle
  }));
  const crash = checkPlayerCrash(claim, one, other);
  if (!crash) return null;
  first.driver.playerCrashes.set(second.id, now);
  second.driver.playerCrashes.set(first.id, now);
  const { hardness } = feelCrash(crash, other.vehicle, one.vehicle);
  if (isMinded(first, second, [one, other], now))
    for (const { id, match } of [first, second]) match.crash(id, hardness);
  return packPlayerCrash(crash);
}
