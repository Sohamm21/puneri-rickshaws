// How fast the guess follows a line that has become slower, as a share per message.
const DRIFT = 0.02;

// Seconds on the clock of this page.
export const getNow = () => performance.now() / 1000;

// Guesses how far another clock is behind ours, from messages that carry its time. They arrive
// unevenly, so the quickest one counts. All times are in seconds.
export function createClockGuess() {
  let gap = null;

  // Takes a message sent at `time` by the other clock that arrived at `now` by ours.
  function add(time, now) {
    const measured = now - time;
    if (gap === null || measured < gap) gap = measured;
    else gap += (measured - gap) * DRIFT;
  }

  return {
    add,
    // Forgets everything, because the other clock has started again.
    reset: () => (gap = null),
    // The time that a message arriving at `now` would carry if it was as quick as the quickest.
    read: (now) => now - gap
  };
}
