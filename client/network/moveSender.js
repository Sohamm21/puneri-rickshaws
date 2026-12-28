import { MOVES } from '../../shared/config.js';
import { packMove } from '../../shared/moves.js';

const PAUSE = 1 / MOVES.perSecond;

// Passes on where the player drives, but not more often than the others need it. Call the result
// every frame with the driving state and the time in seconds.
export function createMoveSender(send) {
  let nextTime = 0;
  return function sendMove(state, now) {
    if (now < nextTime) return;
    // Counted from when it was due, or frames that do not fit the pause would make it slower.
    nextTime = Math.max(nextTime + PAUSE, now);
    send(packMove(state, now));
  };
}
