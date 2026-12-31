import { TRIPS } from '../config.js';

const { jam: JAM } = TRIPS;
const MOST_IN_RING = 12;
const STANDING = 0.3;

// Everybody who waits for the next one in a ring that `vehicle` is in, or null if it is in none.
function findRing(vehicle) {
  const ring = [vehicle];
  let next = vehicle.heldUpBy;
  while (next && next !== vehicle) {
    if (ring.includes(next) || ring.length > MOST_IN_RING) return null;
    ring.push(next);
    next = next.heldUpBy;
  }
  return next ? ring : null;
}

// Notes for how long a vehicle has been standing, and sorts out vehicles that all wait for each other: the
// first one squeezes past the rest, but never a bus at a stop, which would swing into them. Returns whether it is stuck for good.
export function watchJam(vehicle, dt) {
  // Two riders that touch in a turn can hold each other back although both want to go on, so what counts is
  // how far they got.
  const moved = Math.abs(vehicle.distance - vehicle.previous.distance);
  vehicle.stuckFor = moved < STANDING * dt ? vehicle.stuckFor + dt : 0;
  vehicle.bargeLeft = Math.max(0, vehicle.bargeLeft - dt);
  if (vehicle.bargeLeft === 0) vehicle.barging = null;
  if (vehicle.stuckFor > JAM.after && !vehicle.barging && !vehicle.halt) {
    const ring = findRing(vehicle);
    if (ring && !ring.some(({ barging }) => barging)) {
      Object.assign(vehicle, { barging: ring, bargeLeft: JAM.time });
    }
  }
  return vehicle.stuckFor > JAM.mostStuck;
}
