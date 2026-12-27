import { cleanHorn } from '../shared/horns.js';
import { cleanName } from '../shared/room.js';

const STORAGE_KEY = 'puneri-rickshaws-player';

// Name and horn from the last visit. Private windows can refuse to store anything.
export function loadPlayer() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Starts afresh.
  }
  return { name: cleanName(saved?.name), horn: cleanHorn(saved?.horn) };
}

export function savePlayer({ name, horn }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name, horn }));
  } catch {
    // Playing works without it.
  }
}
