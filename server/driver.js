import {
  BACKFIRE,
  BIKE,
  CHAT,
  CROSSER_SHARING,
  GUTKA,
  LYING_BIKE,
  MOVES,
  PLAYER_CRASH,
  TRAFFIC_SHARING,
  UPPER_BEAM
} from '../shared/config.js';
import { createTravelCheck } from '../shared/moveRules.js';
import { createAccidentLimit } from '../shared/traffic/crashRules.js';
import { createBeamLamp } from '../shared/upperBeam.js';

// Whoever keeps pressing gets a few bangs while the silencer heats up, and as many again while it cools.
const BANGS = { mostInLimitTime: 2 * BACKFIRE.bangs, limitTime: BACKFIRE.coolingTime };
const FALLS = { mostInLimitTime: 1, limitTime: BIKE.fall.downTime };

// What only the server knows about somebody who drives this `vehicle` from the time `now` on: whether they
// can have got somewhere, and how often they may do things.
export function createDriver(map, vehicle, now) {
  const isBike = vehicle === 'bike';
  const never = () => false;
  return {
    vehicle,
    travel: createTravelCheck(map, now, vehicle),
    canHonk: createAccidentLimit({ mostInLimitTime: 1, limitTime: MOVES.hornPause }),
    canChat: createAccidentLimit({ mostInLimitTime: 1, limitTime: CHAT.pause }),
    canPutBack: createAccidentLimit({
      mostInLimitTime: 1,
      limitTime: MOVES.putBackPause
    }),
    canCrash: createAccidentLimit(TRAFFIC_SHARING.crash),
    canCrashWithPlayer: createAccidentLimit(PLAYER_CRASH.claims),
    // When this driver last crashed with each of the others, by their id.
    playerCrashes: new Map(),
    // The same for those that a passenger minded.
    mindedCrashes: new Map(),
    canShove: createAccidentLimit(LYING_BIKE.claims),
    // When the bike of this driver last went over.
    fellAt: -Infinity,
    canKnockDown: createAccidentLimit(CROSSER_SHARING.knockdown),
    canBang: isBike ? createAccidentLimit(BANGS) : never,
    canSpit: isBike
      ? never
      : createAccidentLimit({ mostInLimitTime: 1, limitTime: GUTKA.pause }),
    // When this driver last spat, until that has hit somebody, and until when gutka cannot hit him again.
    spatAt: -Infinity,
    cleanUntil: -Infinity,
    beam: createBeamLamp({ slack: UPPER_BEAM.slack }),
    // When this driver last flashed the upper beam, and until when nobody can blind him again.
    flashedAt: -Infinity,
    unblindedUntil: -Infinity,
    canFall: isBike ? createAccidentLimit(FALLS) : never
  };
}
