import { GOAL } from '../config.js';
import { clamp, lerp } from '../math.js';

// What each kind of goal counts of a driver { money, trips }.
const COUNTS = { money: ({ money }) => money, trips: ({ trips }) => trips };

// Picks one of the items of a list. `random` is from random.js.
const pick = (items, random) => items[Math.floor(random() * items.length)];

// Draws what somebody who drives alone with this `vehicle` has to reach, as { kind, target, length }: rupees or trips,
// within `length` seconds.
export function drawGoal(random, vehicle) {
  const kind = pick(Object.keys(COUNTS), random);
  const minutes = pick(GOAL.minutes, random);
  const difficulty = lerp(GOAL.difficulty.from, GOAL.difficulty.to, random());
  const step = GOAL.steps[kind];
  const amount = GOAL.perMinute[kind][vehicle] * minutes * difficulty;
  return { kind, target: Math.round(amount / step) * step, length: minutes * 60 };
}

// Follows a goal of drawGoal through one match.
export function createGoalScore({ kind, target, length }) {
  let done = 0;
  let isClose = false;

  // How much should be done by now to get there in time. Nobody has been paid in the first seconds.
  function getPace(timeLeft) {
    const share = (length - timeLeft - GOAL.firstTrip) / (length - GOAL.firstTrip);
    return target * clamp(share, 0, 1);
  }

  return {
    isReached: () => done >= target,
    // Counts what the driver has now. Returns whether only a little is missing for the first time.
    update(driver) {
      done = COUNTS[kind](driver);
      const isNewlyClose =
        !isClose && done < target && target - done <= GOAL.closeLeft[kind];
      isClose ||= isNewlyClose;
      return isNewlyClose;
    },
    getView: (timeLeft) => ({ kind, target, length, done, pace: getPace(timeLeft) })
  };
}
