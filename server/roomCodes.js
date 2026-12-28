import { ROOM } from '../shared/config.js';
import { createCode } from '../shared/room.js';

// Codes of the rooms on this server, from the moment one is picked. Asking whether a code is free
// takes a while, so two rooms opened at the same moment could otherwise get the same one.
const reservedCodes = new Set();

// Reserves a code that no open room has, or returns null if none is found. `isInUse` asks whether
// a room with this code is open. Give the code back with `releaseCode`.
export async function reserveCode(isInUse, pickCode = createCode) {
  for (let i = 0; i < ROOM.codeTries; i++) {
    const code = pickCode();
    if (reservedCodes.has(code)) continue;
    reservedCodes.add(code);
    try {
      if (!(await isInUse(code))) return code;
    } catch (error) {
      releaseCode(code);
      throw error;
    }
    releaseCode(code);
  }
  return null;
}

// Lets another room have this code again.
export function releaseCode(code) {
  reservedCodes.delete(code);
}
