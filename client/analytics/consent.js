const STORAGE_KEY = 'mh12-counting';
const ANSWERS = ['yes', 'no'];

// Whether this player may be counted: true, false, or null if they were not asked yet.
export function loadConsent() {
  let answer = null;
  try {
    answer = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Private windows can refuse to store anything. Then they are asked again next time.
  }
  return ANSWERS.includes(answer) ? answer === 'yes' : null;
}

// Remembers the answer for the next visit.
export function saveConsent(isAllowed) {
  try {
    localStorage.setItem(STORAGE_KEY, isAllowed ? 'yes' : 'no');
  } catch {
    // Playing works without it.
  }
}
