// Metres that a vehicle may have moved since the traffic noted its place in this step, for example when shoved.
const SLACK = 2;

// Whether a vehicle of the traffic may be within `reach` metres of { x, z }. Working out exactly where each one is
// takes much longer, and most are far away.
export function isRoughlyNear({ place }, { x, z }, reach) {
  return Math.hypot(place.x - x, place.z - z) < reach + SLACK;
}
