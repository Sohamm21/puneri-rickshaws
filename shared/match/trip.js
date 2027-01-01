import { PASSENGERS } from '../config.js';
import { clamp, lerp } from '../math.js';

const { mood: MOOD } = PASSENGERS;

// Somebody on the back seat, who pays `amount` rupees at the spot numbered `to`, after `metres` of
// road.
export function createTrip({ id, kind, to }, { amount, metres }) {
  return {
    passenger: id,
    kind,
    to,
    amount,
    metres,
    // Seconds until the passenger finds that it takes too long.
    timeLeft: metres / MOOD.tripSpeed + MOOD.spareTime,
    mood: 100,
    // Seconds since something went wrong.
    calmFor: 0
  };
}

// Whether so little of a trip is left, with `metres` still to go, that the passenger puts up with a fall.
export function isNearlyThere(trip, metres) {
  return metres <= trip.metres * PASSENGERS.nearlyThere;
}

const isLate = ({ timeLeft }) => timeLeft < 0;

// Each function below that annoys the passenger returns whether that was too much, and they get off.
function lowerMood(trip, amount) {
  trip.mood = clamp(trip.mood - amount, 0, 100);
  trip.calmFor = 0;
  return trip.mood === 0;
}

// Moves a trip on. A late passenger gets more and more annoyed, and one who is driven smoothly calms down.
export function updateTrip(trip, dt, isMoving = true) {
  trip.timeLeft -= dt;
  if (isLate(trip)) return lowerMood(trip, MOOD.delay * dt);
  if (!isMoving) return false;
  trip.calmFor += dt;
  const { after, rate } = MOOD.calm;
  if (trip.calmFor > after) trip.mood = Math.min(100, trip.mood + rate * dt);
  return false;
}

// A wheel hit a pothole hard, which is `depth` metres deep.
export function shakePassenger(trip, depth) {
  const [shallow, deep] = MOOD.pothole.depth;
  const share = clamp((depth - shallow) / (deep - shallow), 0, 1);
  return lowerMood(trip, lerp(...MOOD.pothole.cost, share));
}

// Black smoke came in.
export function smokePassenger(trip) {
  return lowerMood(trip, MOOD.smoke);
}

// An auto driver spat gutka at the bike.
export function spitAtPassenger(trip) {
  return lowerMood(trip, MOOD.gutka);
}

// A horn was sounded too close, or too often. `cost` is one of HONKING.cost.
export function honkAtPassenger(trip, cost) {
  return lowerMood(trip, cost);
}

// The vehicle crashed with another one. `hardness` is from 0 to 1.
export function scarePassenger(trip, hardness) {
  return lowerMood(trip, lerp(...MOOD.crash, clamp(hardness, 0, 1)));
}
