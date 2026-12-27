import { pickTimeOfDay } from '../shared/timeOfDay.js';

const STORAGE_KEY = 'puneri-rickshaws-time-of-day';

// Picks another time of day than last time, also when the page was closed in between. Private
// windows can refuse to store anything, and then the same one can come twice.
export function pickNextTimeOfDay() {
  let last = null;
  try {
    last = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Any of them will do.
  }
  const next = pickTimeOfDay(last);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Playing works without it.
  }
  return next;
}
