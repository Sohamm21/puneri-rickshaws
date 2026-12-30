import { MATCH } from '../../shared/config.js';

const { warningAt, countFrom } = MATCH.countdown;

// Reads the end of a match from its clock. `read(timeLeft)` returns { warning: 30 } once, then { count: 10 } down to
// { count: 1 }, each at its own second and once, and null at all other times. The clock of a room is set right now and
// then: what was missed stays away, and a jump back repeats nothing.
export function createCountdown() {
  let last = Infinity;

  function read(timeLeft) {
    const second = Math.ceil(timeLeft);
    // Another match has begun.
    if (second > warningAt + MATCH.clockPause) last = Infinity;
    if (second >= last || second > warningAt || second < 1) return null;
    // Whoever comes back into a match between the two is not told the wrong time.
    const isWarning = second === warningAt;
    last = second;
    if (second <= countFrom) return { count: second };
    return isWarning ? { warning: second } : null;
  }

  return { read };
}
