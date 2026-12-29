import { ACCIDENT, PLAYER_CRASH, RIVALS } from '../../../shared/config.js';
import {
  feelCrash,
  getMassShare,
  getMeetingSide,
  getVelocityAfter,
  guessCrash,
  isFelledBy,
  judgeCrash,
  packPlayerCrash,
  readPlayerCrash
} from '../../../shared/playerCrash.js';
import { getPushOut, getWayThrough } from '../../../shared/street/footprint.js';
import { getDirections } from '../../../shared/traffic/impact.js';

const STILL = { x: 0, z: 0 };
// How somebody slides out of another one, after a crash and from inside.
const GIVE_WAY = { maxKnock: Infinity, slideOutSpeed: PLAYER_CRASH.slideOutSpeed };
const PART = { maxKnock: 0, slideOutSpeed: PLAYER_CRASH.partSpeed };

// Which way somebody who scrapes along the side of a rival is turned away from them: 1 is all to the left and -1 all to
// the right. 0 if their noses do not point at each other. `away` { x, z } leads out of the rival.
function getGlance(player, rival, away) {
  const [own, other] = [player, rival].map(({ yaw }) => getDirections(yaw));
  const dot = (first, second) => first.x * second.x + first.z * second.z;
  const besides = dot(other.right, away);
  const isTurnedAway = dot(own.forward, other.right) * besides >= 0;
  return isTurnedAway ? 0 : -dot(own.right, away) * Math.abs(besides);
}

// Keeps the player and the others in a room out of each other, and lets both feel a crash. Each page only moves its own
// player. Whoever notices a crash first judges it for both and tells the other one with `onCrash(id, numbers)`.
// `getBodies` lists the others as { id, vehicle, state, velocity, isSolid, hasJustFallen }, `knock(id, velocity)` gives
// one of them another velocity after a crash, `getVehicle` says what the player drives, and
// `isSolid` whether they can be hit now. `onFeel` gets the crash of feelCrash, the `vehicle` of the other one and
// `canFall`, which is false for a bike that the same player has just knocked down.
export function createRivalContact({
  driving,
  getBodies,
  knock,
  getVehicle,
  isSolid,
  onCrash,
  onFeel
}) {
  let time = 0;
  // When the last crash with each of the others was, also of two of them with each other, and when they last knocked the player down.
  const crashes = new Map();
  const knockdowns = new Map();
  // When the player last touched each of them after a crash. Whoever keeps pushing bounces off again and again.
  const touches = new Map();
  // The direction out of everybody whom the player touches, as from findWayOut.
  const sides = new Map();
  // Whoever drove into the player while one of them could not be hit, and since when. That is no crash later on either.
  const inside = new Map();
  // When others were seen to be felled by each other, before the news of it is here.
  const felled = new Map();
  // Everybody whose hit would fell the player's bike, without the word of the other page yet: { since, depth } with how
  // deep they were inside each other.
  const waiting = new Map();
  // Crashes that other pages told of before the two touch on this one, as { half, time }.
  const claims = new Map();

  const isWithin = (times, id, seconds) => time - (times.get(id) ?? -Infinity) < seconds;

  // The player as shared/playerCrash.js wants them.
  const describePlayer = () => ({
    ...driving.getState(),
    velocity: driving.getVelocity(),
    vehicle: getVehicle()
  });

  // Lets the player feel their half of a crash with a `rival` as from describeRival. The rival moves on as it threw
  // them, because their own news of it takes a moment. Returns that velocity.
  function feel(half, rival) {
    crashes.set(rival.id, time);
    const player = describePlayer();
    const { closing, away, turn } = half;
    const forRival = { closing, away: { x: -away.x, z: -away.z } };
    const velocity = getVelocityAfter(half, player, rival);
    // A bike that goes over stays in front of whoever hit it until its fall is seen, or there would be a gap by then.
    const rivalVelocity = isFelledBy(forRival, rival, player)
      ? velocity
      : getVelocityAfter(forRival, rival, player);
    knock(rival.id, rivalVelocity);
    const push = {
      x: velocity.x - player.velocity.x,
      z: velocity.z - player.velocity.z
    };
    driving.takeHit({ push, turn });
    const canFall = !isWithin(knockdowns, rival.id, PLAYER_CRASH.sameBikePause);
    const crash = feelCrash(half, player.vehicle, rival.vehicle);
    if (onFeel(crash, rival, canFall)) knockdowns.set(rival.id, time);
    return rivalVelocity;
  }

  // One of `getBodies` as shared/playerCrash.js wants them.
  const describeRival = ({ state, ...rival }) => ({ ...state, ...rival });

  // Which way leads the player out of a rival whom they touch: { x, z, depth }, or null if they do not. They leave
  // through the side that they came in from. A bike is so narrow that it could slip through the other one otherwise.
  function findWayOut(rival) {
    const player = describePlayer();
    const shortest = getPushOut(player, rival);
    if (!shortest) {
      sides.delete(rival.id);
      return null;
    }
    const side = sides.get(rival.id) ?? getMeetingSide(player, rival) ?? shortest;
    const way = getWayThrough(player, rival, side);
    sides.set(rival.id, way);
    return way;
  }

  // Looks whether the player has just crashed with a rival whom they touch. `away` leads out of them. Returns how the
  // rival moves now, or null while the other page still has to say that it was a hit.
  function findCrash(rival, away) {
    if (isWithin(crashes, rival.id, ACCIDENT.pause)) return rival.velocity;
    const crash = judgeCrash(describePlayer(), rival, away);
    if (!crash) return rival.velocity;
    const { time: againTime, leastClosing } = PLAYER_CRASH.again;
    const isBounce = crash.first.closing < leastClosing;
    if (isBounce && isWithin(touches, rival.id, againTime)) return rival.velocity;
    if (isFelledBy(crash.first, describePlayer(), rival)) {
      const { waitTime, leastDepth } = PLAYER_CRASH.agree;
      const wait = waiting.get(rival.id) ?? { since: time, depth: 0 };
      wait.depth = Math.max(wait.depth, getPushOut(describePlayer(), rival)?.depth ?? 0);
      waiting.set(rival.id, wait);
      if (time - wait.since < waitTime || wait.depth < leastDepth) return null;
    }
    onCrash(rival.id, packPlayerCrash(crash.second));
    return feel(crash.first, rival);
  }

  // Keeps the player out of a rival with this `velocity`. Both pages do it, so each takes the share of the speed
  // between them that their weights give it. If each only stopped driving into the other one, two who steer against
  // each other would both slide along their own nose and end up inside each other. Whoever scrapes along the other one
  // is turned away from them.
  function stopAt(rival, velocity, away, dt) {
    const player = describePlayer();
    const [ownSpeed, rivalSpeed] = [player.velocity, velocity].map(
      ({ x, z }) => x * away.x + z * away.z
    );
    const share = getMassShare(player.vehicle, rival.vehicle);
    const together = ownSpeed + (rivalSpeed - ownSpeed) * share;
    const stopped = driving.leanAway(
      { ...away, depth: away.depth * share },
      together,
      dt,
      GIVE_WAY
    );
    const turn = getGlance(player, rival, away) * stopped * PLAYER_CRASH.glanceTurn;
    driving.takeHit({ push: STILL, turn });
  }

  // Two others run into each other. News of that takes a moment, and without this guess one of them would seem to drive on
  // through the other one and into the player. The news that a bike fell in it may come before that of where they are.
  function watchOthers() {
    const others = getBodies()
      .filter((body) => body.isSolid || body.hasJustFallen)
      .map(describeRival);
    others.forEach((first, i) => {
      for (const second of others.slice(i + 1)) {
        const pair = `${first.id} ${second.id}`;
        if (isWithin(crashes, pair, ACCIDENT.pause)) continue;
        const after = guessCrash(first, second);
        if (!after) continue;
        crashes.set(pair, time);
        knock(first.id, after.first);
        knock(second.id, after.second);
        for (const id of after.felled) felled.set(id, time);
      }
    });
  }

  // Lets the player feel a crash that the page of a rival told of, once the two touch here as well. Before that the player
  // would be thrown by somebody who is still seen to be away, or who has just missed them.
  function settleClaim(rival, isTouching) {
    const claim = claims.get(rival.id);
    if (!claim) return;
    const { holdTime, reach } = PLAYER_CRASH.agree;
    if (time - claim.time > holdTime) {
      claims.delete(rival.id);
      return;
    }
    const player = describePlayer();
    const grown = {
      ...player,
      halfWidth: player.halfWidth + reach,
      halfLength: player.halfLength + reach
    };
    if (!isTouching && !getPushOut(grown, rival)) return;
    claims.delete(rival.id);
    if (isSolid()) feel(claim.half, rival);
  }

  // Whether the player can crash with a rival now, and not with one who is about to go down.
  const canBeHit = ({ id, isSolid: isStanding }) =>
    isStanding && !isWithin(felled, id, RIVALS.lead.newsTime);

  // Call once per physics step, after world.step().
  function update(dt) {
    time += dt;
    watchOthers();
    for (const rival of getBodies().map(describeRival)) {
      const away = findWayOut(rival);
      settleClaim(rival, Boolean(away));
      if (!away) {
        inside.delete(rival.id);
        waiting.delete(rival.id);
      } else if (!isSolid() || !canBeHit(rival)) {
        if (!inside.has(rival.id)) inside.set(rival.id, time);
      } else if (inside.has(rival.id)) driving.leanAway(away, -Infinity, dt, PART);
      else {
        const velocity = findCrash(rival, away);
        if (velocity) {
          stopAt(rival, velocity, away, dt);
          if (crashes.has(rival.id)) touches.set(rival.id, time);
        }
      }
    }
  }

  // Takes the numbers of a crash that the page of the player `from` has noticed first.
  function receive({ from, numbers }) {
    const half = readPlayerCrash(numbers);
    const rival = getBodies().find(({ id }) => id === from);
    if (!half || !rival || !isSolid()) return;
    // A bike that falls in this crash cannot be hit any more when the news of it comes, so that does not count.
    const isInside = inside.has(from) && !isWithin(inside, from, ACCIDENT.pause);
    if (isInside) return;
    // Usually both notice it, and then each has felt it already.
    if (isWithin(crashes, from, ACCIDENT.pause)) return;
    claims.set(from, { half, time });
    settleClaim(describeRival(rival), sides.has(from));
  }

  return { update, receive };
}
