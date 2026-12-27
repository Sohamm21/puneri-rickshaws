import { cleanTimeOfDay, pickTimeOfDay, TIMES_OF_DAY } from '../shared/timeOfDay.js';

const STORAGE_KEY = 'puneri-rickshaws-time';

// What a player can choose instead of one of the times of day.
export const RANDOM_TIME = 'random';

// Turns anything that was stored into { choice, last }, where `last` is the time that was shown
// last, or null.
export function cleanTimes(saved) {
  const { choice, last } = saved ?? {};
  return {
    choice: TIMES_OF_DAY.includes(choice) ? choice : RANDOM_TIME,
    last: TIMES_OF_DAY.includes(last) ? last : null
  };
}

// The time of day to show for a choice. A random one is never the same as last time.
export function getNextTime({ choice, last }, random = Math.random) {
  return choice === RANDOM_TIME ? pickTimeOfDay(last, random) : cleanTimeOfDay(choice);
}

// The choice from the last visit. Private windows can refuse to store anything.
export function loadTimes() {
  try {
    return cleanTimes(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return cleanTimes(null);
  }
}

// Remembers the choice, and what was shown, for the next visit.
export function saveTimes({ choice, last }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice, last }));
  } catch {
    // Playing works without it.
  }
}
