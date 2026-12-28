import { cleanHorn } from '../shared/horns.js';
import { cleanName } from '../shared/room.js';
import { cleanVehicle } from '../shared/vehicles.js';

const STORAGE_KEY = 'puneri-rickshaws-player';

// Name, horn and vehicle for practising from the last visit. Private windows can refuse to store anything.
export function loadPlayer() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Starts afresh.
  }
  return {
    name: cleanName(saved?.name),
    horn: cleanHorn(saved?.horn),
    vehicle: cleanVehicle(saved?.vehicle)
  };
}

export function savePlayer({ name, horn, vehicle }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name, horn, vehicle }));
  } catch {
    // Playing works without it.
  }
}
