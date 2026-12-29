import { BIKE, GUTKA } from '../shared/config.js';
import { unpackPlayer } from '../shared/moves.js';

// An auto driver spits, and the others see it, if he has gutka left. The parts are those of getParts in MatchRoom.js.
export function letSpit({ id, driver, player, match }, now) {
  if (!driver?.canSpit(now) || !match.spit(id)) return;
  player.spits = (player.spits + 1) % 256;
  driver.spatAt = now;
}

// Whether gutka from the auto `one` can have reached the bike `other`, both driving states.
function canReach(one, other) {
  return Math.hypot(one.x - other.x, one.z - other.z) <= GUTKA.claim.reach;
}

// The page of an auto driver says that his gutka landed on somebody's bike. It takes a spit that the server knows of,
// and each one hits only once. Nothing more happens to a biker who lies on the road or has just been hit.
export function letSpitHit(spitter, victim, now) {
  const { driver } = spitter;
  if (!driver || victim.driver?.vehicle !== 'bike') return;
  if (now - driver.spatAt > GUTKA.claim.time) return;
  if (!canReach(unpackPlayer(spitter.player), unpackPlayer(victim.player))) return;
  driver.spatAt = -Infinity;
  if (now - victim.driver.fellAt < BIKE.fall.downTime) return;
  if (now < victim.driver.cleanUntil) return;
  victim.driver.cleanUntil = now + GUTKA.safeTime;
  victim.match.spitAt(victim.id, spitter.id);
}
