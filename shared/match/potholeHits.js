import { PASSENGERS, POTHOLES, RICKSHAW } from '../config.js';
import { createAccidentLimit } from '../traffic/crashRules.js';

const { potholes: RULES } = PASSENGERS;
// The middle of a rickshaw is at most this far from a hole that one of its wheels is in.
const REACH =
  Math.hypot(RICKSHAW.rearWheelX, RICKSHAW.wheelbase / 2) + POTHOLES.furthestReach;

const getApart = (one, other) => Math.hypot(one.x - other.x, one.z - other.z);

// The number of the pothole that a wheel at { x, z } has just hit, or null if none is near enough.
export function findPothole(potholes, wheel) {
  let nearest = null;
  let shortest = POTHOLES.furthestReach;
  potholes.forEach((pothole, i) => {
    const apart = getApart(pothole, wheel);
    if (apart > shortest) return;
    nearest = i;
    shortest = apart;
  });
  return nearest;
}

// Judges the potholes that the page of one driver reports. `isNew(index, place, now)` says whether
// this can be true, and is not just another wheel in the same hole. `place` is where the driver was
// last, and `now` is in seconds.
export function createPotholeCheck(potholes) {
  const isAllowed = createAccidentLimit(RULES);
  const lastHits = new Map();
  return function isNew(index, place, now) {
    const pothole = Number.isInteger(index) ? potholes[index] : null;
    if (!pothole || !place || getApart(pothole, place) > REACH + RULES.slack)
      return false;
    if (now - (lastHits.get(index) ?? -Infinity) < RULES.sameHitTime) return false;
    if (!isAllowed(now)) return false;
    lastHits.set(index, now);
    return true;
  };
}
