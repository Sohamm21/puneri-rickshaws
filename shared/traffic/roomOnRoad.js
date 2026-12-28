import { TRAFFIC } from '../config.js';
import { clamp } from '../math.js';

// What a driver knows about the road there, as described in trips.js, or null on a road without trips.
export function getRoom({ path, distance }) {
  return path?.isLoop ? path.read(distance).room : null;
}

// Keeps a sideways position between two edges, for a vehicle this wide. Without enough room it goes in the
// middle.
function keepBetween(offset, from, to, halfWidth) {
  const [least, most] = [from + halfWidth, to - halfWidth];
  return least > most ? (from + to) / 2 : clamp(offset, least, most);
}

// Keeps a sideways position on the part of the road that a vehicle normally uses.
export function keepInRoom(offset, vehicle) {
  const room = getRoom(vehicle);
  return room ? keepBetween(offset, room.from, room.to, vehicle.halfWidth) : offset;
}

// How far to the left and right the middle of a vehicle can go to get past something, as [least, most].
export function getPassingRange(vehicle) {
  const { halfWidth } = vehicle.size ?? vehicle;
  const furthest = TRAFFIC.wayAround.halfWidth;
  const { passFrom, passTo } = getRoom(vehicle) ?? {
    passFrom: -furthest,
    passTo: furthest
  };
  return [
    keepBetween(-Infinity, passFrom, passTo, halfWidth),
    keepBetween(Infinity, passFrom, passTo, halfWidth)
  ];
}
