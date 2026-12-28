import { CROSSER_SHARING, PEOPLE } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';
import { createStride, takeSteps, turnTowards } from '../../shared/people/bodyMotion.js';
import { moveHand } from '../../shared/people/crosserHand.js';
import { readCrossers } from '../../shared/people/crosserSnapshot.js';
import { startFall, updateFall } from '../../shared/people/fallenPerson.js';
import { createHolds } from './holds.js';

const { crossing: CROSSING, accident: ACCIDENT } = PEOPLE;
const { follow: FOLLOW } = CROSSER_SHARING;
const STANDING = { across: 0, along: 0 };
const LONG_GONE = ACCIDENT.lyingTime + ACCIDENT.fadeTime;
// Long enough for a body to come to rest, and the steps in which that is worked out.
const FALLING_TIME = 3;
const FALLING_STEP = 1 / 30;

// Somebody who was knocked over before this page was looking, so nobody knows how.
function createOldFall(yaw, isGone) {
  const fall = startFall({ velocity: { x: 0.01, z: 0 }, yaw, pose: 0.3 });
  for (let time = 0; time < FALLING_TIME; time += FALLING_STEP) {
    updateFall(fall, FALLING_STEP);
  }
  if (isGone) fall.stillFor = LONG_GONE;
  return fall;
}

// Puts somebody on their feet at a place of the server, without walking there.
function placeAt(crosser, { distance, offset, turn }) {
  Object.assign(crosser, createStride(crosser.stride), {
    distance,
    offset,
    turn,
    velocity: { ...STANDING },
    fall: null,
    // The street works out again how high they stand.
    ground: null
  });
}

// Moves the people of this page like those of the server, from its snapshots. `people` is from
// roadCrossers.js. They walk with their own legs: whatever a correction adds, they take steps for.
export function createCrosserFollower({ crossers, slideOn, getPlacement }) {
  const holds = createHolds();
  let latest = null;

  function reset() {
    latest = null;
    holds.clear();
  }

  // Takes a snapshot that arrived at `now`, in seconds.
  function receive(bytes, now) {
    const snapshot = readCrossers(bytes, crossers);
    if (!snapshot) return;
    latest = snapshot;
    holds.release(now);
  }

  // Walks one frame towards where the server has them.
  function walk(crosser, { distance, offset, velocity, turn }, { age, isLost }, dt) {
    const wanted = isLost ? STANDING : velocity;
    const missing = {
      across:
        clamp(offset + velocity.across * age, -CROSSING.waitOffset, CROSSING.waitOffset) -
        crosser.offset,
      along: distance + velocity.along * age - crosser.distance
    };
    const metres = Math.hypot(missing.across, missing.along);
    if (metres > FOLLOW.jump) {
      placeAt(crosser, { distance, offset, turn });
      return;
    }
    const isStanding = wanted.across === 0 && wanted.along === 0;
    const isThere = isStanding && metres < FOLLOW.closeEnough;
    const pull = isThere
      ? 0
      : Math.min(FOLLOW.rate, FOLLOW.fastestCorrection / Math.max(metres, 0.001));
    // They speed up and slow down like the ones on the server.
    const most = CROSSING.acceleration * dt;
    for (const axis of ['across', 'along']) {
      const change = wanted[axis] + missing[axis] * pull - crosser.velocity[axis];
      crosser.velocity[axis] += clamp(change, -most, most);
    }
    crosser.offset += crosser.velocity.across * dt;
    crosser.distance += crosser.velocity.along * dt;
    takeSteps(crosser, Math.hypot(crosser.velocity.across, crosser.velocity.along), dt);
    crosser.turn = turnTowards(crosser.turn, turn, CROSSING.turnRate, dt);
  }

  // Shows one person as in the snapshot.
  function followOne(crosser, snapshot, timing, dt) {
    if (snapshot.isFallen && !crosser.fall) {
      placeAt(crosser, snapshot);
      crosser.fall = createOldFall(getPlacement(crosser).yaw, snapshot.isGone);
    } else if (crosser.fall && !snapshot.isFallen) {
      placeAt(crosser, snapshot);
    }
    if (crosser.fall) slideOn(crosser, dt);
    else walk(crosser, snapshot, timing, dt);
    crosser.handChoice.side = crosser.fall ? 0 : snapshot.arm;
    moveHand(crosser, dt);
  }

  // Moves everybody on by one frame. `timing` is how old the snapshot is, as { age, isLost } of
  // trafficFollower.js.
  function update(dt, timing) {
    if (!latest) return;
    crossers.forEach((crosser, i) => {
      if (holds.has(crosser)) slideOn(crosser, dt);
      else followOne(crosser, latest[i], timing, dt);
    });
  }

  return { reset, receive, update, hold: holds.add, confirm: holds.confirm };
}
