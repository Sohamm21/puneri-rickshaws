import { cleanPlate, makePlate } from '../shared/numberPlates.js';
import { cleanName } from '../shared/room.js';
import { cleanVehicle } from '../shared/vehicles.js';
import { pickHorn } from './audio/availableHorns.js';

const STORAGE_KEY = 'puneri-rickshaws-player';

// Name, number plate, horn and vehicle for practising from the last visit. Private windows can refuse to store anything.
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
    horn: pickHorn(saved?.horn),
    vehicle: cleanVehicle(saved?.vehicle)
  };
}

export function savePlayer({ name, plate, horn, vehicle }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name, plate, horn, vehicle }));
  } catch {
    // Playing works without it.
  }
}
