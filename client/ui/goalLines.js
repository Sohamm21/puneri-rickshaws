import { clamp } from '../../shared/math.js';
import { formatTime } from './formatTime.js';
import { countTrips, formatMoney } from './teamNames.js';

// The goal of somebody who drives alone in words. `goal` is that of a view of shared/match/match.js. Nothing here is
// drawn.

const FORMATS = { money: formatMoney, trips: countTrips };

// What has to be done and in how much time, such as "₹450 in 4:00".
export const describeGoal = ({ kind, target, length }) =>
  `${FORMATS[kind](target)} in ${formatTime(length)}`;

// How it goes while driving: the `target`, what is still `missing`, whether the driver is `isBehind` the `pace` that
// gets him there in time, and both as shares of the bar.
export function describeGoalRace({ kind, target, done, pace }) {
  const isBehind = done < pace;
  return {
    target: FORMATS[kind](target),
    missing: `${FORMATS[kind](Math.max(0, target - done))} to go`,
    isBehind,
    words: isBehind ? 'Hurry!' : 'On time',
    filled: clamp(done / target, 0, 1),
    pace: clamp(pace / target, 0, 1)
  };
}

// The end of it, as { kind, isReached, filled, title, reason }, where `filled` is the share of the target. `timeLeft` is what the clock still showed.
export function describeGoalResult({ kind, target, done }, timeLeft) {
  const isReached = done >= target;
  return {
    kind,
    isReached,
    filled: clamp(done / target, 0, 1),
    title: isReached ? 'Target reached!' : 'Target missed',
    reason: isReached
      ? `${FORMATS[kind](target)} with ${formatTime(timeLeft)} left`
      : `${kind === 'money' ? formatMoney(done) : done} of ${FORMATS[kind](target)}`
  };
}
