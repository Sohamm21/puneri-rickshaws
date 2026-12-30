import { cleanHorn } from '../shared/horns.js';
import { cleanLook } from '../shared/looks.js';
import { cleanPlate, makePlate } from '../shared/numberPlates.js';
import { cleanName } from '../shared/room.js';
import { cleanVehicle } from '../shared/vehicles.js';

const STORAGE_KEY = 'puneri-rickshaws-player';

// Name, number plate, horn, vehicle for practising and look from the last visit. `look` is that of shared/looks.js.
// Private windows can refuse to store anything.
export function loadPlayer() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Starts afresh.
  }
  return {
    name: cleanName(saved?.name),
    plate: cleanPlate(saved?.plate) || makePlate(),
    horn: cleanHorn(saved?.horn),
    vehicle: cleanVehicle(saved?.vehicle),
    look: cleanLook(saved?.look)
  };
}

// Keeps the choices of the player, as loadPlayer returns them, for the next visit.
export function savePlayer({ name, plate, horn, vehicle, look }) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ name, plate, horn, vehicle, look })
    );
  } catch {
    // Playing works without it.
  }
}
