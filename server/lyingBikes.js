import { BIKE, LYING_BIKE } from '../shared/config.js';
import { canTouchLyingBike, packShove, readShove } from '../shared/lyingBike.js';
import { unpackPlayer } from '../shared/moves.js';

// Checks that the player of `first` has shoved the bike of `second`, which has to lie on the road. Both are those of
// getParts in MatchRoom.js. Returns the numbers for the page of the other one, or null if it is not believed. Nobody is
// punished again: the fall has cost them their trip already.
export function letShove(first, second, message, now) {
  if (!first.driver?.canShove(now) || !second.driver) return null;
  const shove = readShove(message);
  const isLying = now - second.driver.fellAt < BIKE.fall.downTime + LYING_BIKE.lateTime;
  if (!shove || !isLying) return null;
  const [driver, bike] = [first, second].map(({ player }) => ({
    ...unpackPlayer(player),
    vehicle: player.vehicle
  }));
  return canTouchLyingBike(driver, bike) ? packShove(shove) : null;
}
