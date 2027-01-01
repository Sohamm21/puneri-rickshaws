import { BIKE, UPPER_BEAM } from '../shared/config.js';
import { unpackPlayer } from '../shared/moves.js';
import { getBeamSide } from '../shared/upperBeam.js';

// A driver flashes the upper beam, and the others see it, unless the lamp still has to cool down or its bulb has
// blown. The parts are those of getParts in MatchRoom.js.
export function letFlash({ driver, player }, now) {
  if (!driver?.beam.flash(now)) return;
  player.flashes = (player.flashes + 1) % 256;
  driver.flashedAt = now;
}

// Whether a beam can do anything to this driver now, who may have just been blinded or lie on the road.
function canBeBlinded({ driver }, now) {
  return now >= driver.unblindedUntil && now - driver.fellAt >= BIKE.fall.downTime;
}

// Blinds whoever is in a beam that is on now. Only the server judges that, from where it knows everybody to be.
// `players` and `drivers` are the Maps of the room, and with `hasTeams` nobody blinds their own team.
export function letBeamsBlind(
  { players, drivers, match, hasTeams, getClearDistance },
  now
) {
  const there = [...players]
    .filter(([id, one]) => one.isConnected && one.isOnStreet && drivers.has(id))
    .map(([id, player]) => ({ id, player, driver: drivers.get(id) }));
  for (const flasher of there) {
    if (now - flasher.driver.flashedAt > UPPER_BEAM.time) continue;
    const source = unpackPlayer(flasher.player);
    const hits = [];
    for (const rival of there) {
      if (rival === flasher || !canBeBlinded(rival, now)) continue;
      if (hasTeams && rival.driver.vehicle === flasher.driver.vehicle) continue;
      const side = getBeamSide(source, unpackPlayer(rival.player), getClearDistance);
      if (!side) continue;
      rival.driver.unblindedUntil = now + UPPER_BEAM.safeTime;
      hits.push({ id: rival.id, side });
    }
    if (hits.length > 0) match.blind(hits, flasher.id);
  }
}
