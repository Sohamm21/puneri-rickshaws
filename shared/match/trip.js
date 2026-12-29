import { PASSENGERS } from '../config.js';
import { clamp, lerp } from '../math.js';

const { mood: MOOD, potholes: POTHOLES, smoke: SMOKE } = PASSENGERS;

// Somebody on the back seat, who pays `amount` rupees at the spot numbered `to`, after `metres` of
// road.
export function createTrip({ id, kind, to }, { amount, metres }) {
  return {
    passenger: id,
    kind,
    to,
    amount,
    // Seconds until the passenger finds that it takes too long.
    timeLeft: metres / MOOD.tripSpeed + MOOD.spareTime,
    mood: 100,
    potholes: 0,
    clouds: 0
  };
}

const isLate = ({ timeLeft }) => timeLeft < 0;

function lowerMood(trip, amount) {
  trip.mood = clamp(trip.mood - amount, 0, 100);
}

// Moves a trip on. A late passenger gets more and more annoyed.
export function updateTrip(trip, dt) {
  trip.timeLeft -= dt;
  if (isLate(trip)) lowerMood(trip, MOOD.delay * dt);
}

// A wheel hit a pothole hard. Returns whether that was one too many, and the passenger gets off.
export function shakePassenger(trip) {
  trip.potholes++;
  lowerMood(trip, MOOD.pothole);
  return trip.potholes >= POTHOLES.most;
}

// Black smoke came in. Returns whether that was one time too many, and the passenger gets off.
export function smokePassenger(trip) {
  trip.clouds++;
  lowerMood(trip, SMOKE.mood);
  return trip.clouds >= SMOKE.most;
}

// The rickshaw crashed with a vehicle. `hardness` is from 0 to 1.
export function scarePassenger(trip, hardness) {
  lowerMood(trip, lerp(...MOOD.crash, clamp(hardness, 0, 1)));
}
