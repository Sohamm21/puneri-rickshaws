import { TRAFFIC } from '../config.js';
import { clamp, lerp } from '../math.js';

const { horn: HORN } = TRAFFIC;

// How much of a vehicle would be in the way of the rickshaw that honked if it drove at `offset`,
// from 0 for nothing to 1.
function getShareInTheWay({ horn, halfWidth }, offset) {
  const reach = halfWidth + horn.halfWidth + HORN.room;
  return clamp(1 - Math.abs(offset - horn.offset) / reach, 0, 1);
}

// Tells a driver that `rickshaw` honked. It is something on the road, as in laneChoice.js, that
// faces along the road in `direction`. Now and then a driver could not care less.
// After a bang everybody reacts, and at once.
export function hearHorn(
  vehicle,
  { distance, offset, halfWidth },
  direction,
  random,
  isBang = false
) {
  const ahead = (vehicle.distance - distance) * direction;
  if (ahead < 0 || ahead - vehicle.halfLength > HORN.reach) return;
  if (!isBang && random() < HORN.ignoredShare) return;
  vehicle.horn = {
    offset,
    halfWidth,
    // Somebody already moving over does not start thinking again.
    reactIn: vehicle.horn || isBang ? 0 : lerp(HORN.quickest, HORN.slowest, random()),
    left: HORN.memory,
    signal: vehicle.horn?.signal ?? 0
  };
}

// Which way a driver who makes room indicates: 1 for their right, -1 for their left, 0 for not at
// all.
function chooseSignal({ horn, offset, wantedOffset, direction }) {
  const missing = (wantedOffset - offset) * direction;
  if (Math.abs(missing) > HORN.signalFrom) return Math.sign(missing);
  return Math.abs(missing) < HORN.signalUntil ? 0 : horn.signal;
}

// Lets time pass for a driver who heard a horn.
export function updateHornReaction(vehicle, dt) {
  const { horn } = vehicle;
  if (!horn) return;
  if (horn.reactIn > 0) {
    horn.reactIn -= dt;
    // Looks for a way out of the way at once, not at the next usual moment.
    if (horn.reactIn <= 0) vehicle.decideIn = 0;
    return;
  }
  horn.signal = chooseSignal(vehicle);
  horn.left -= dt;
  if (horn.left <= 0) vehicle.horn = null;
}

// Clear metres of road that driving at `offset` has to be worth to stay in the honking
// rickshaw's way.
export function getHornCost(vehicle, offset) {
  if (!vehicle.horn || vehicle.horn.reactIn > 0) return 0;
  return HORN.cost * getShareInTheWay(vehicle, offset);
}

// The speed a driver would like to go. With a horn right behind them, they hurry. `pace`
// and `speedLimit` depend on the road and its bends.
export function getWantedSpeed(vehicle) {
  const isHurried = getHornCost(vehicle, vehicle.offset) > 0;
  const wanted = vehicle.cruiseSpeed * (isHurried ? HORN.hurry : 1);
  const { pace = 1, speedLimit = Infinity } = vehicle;
  return Math.min(wanted * pace, speedLimit);
}
