import { PHYSICS } from '../config.js';
import { clamp } from '../math.js';
import { getEnds } from './traffic.js';

// How the server tells the pages where the traffic is: a clock and then 8 bytes for each vehicle, in
// the order of `traffic.vehicles`. Which vehicle is which kind and how it looks is not sent, because
// that is the same on every page.
const CLOCK_BYTES = 4;
const VEHICLE_BYTES = 8;
// What one step of a small whole number stands for: metres, metres a second and radians.
const OFFSET_STEP = 0.01;
const ROLLING_STEP = 0.15;
const HEADING_STEP = 0.0125;
const TURN_RATE_STEP = 0.02;
const MOST_IN_BYTE = 127;
const MOST_IN_TWO_BYTES = 65535;
// Vehicles leave the road a little past its end.
const PAST_THE_END = 5;
const AWAY = 1;
const CRASHED = 2;
// The indicator, from -1 to 1, is kept above the other two.
const SIGNAL_SHIFT = 2;

// How many bytes `count` vehicles take.
export function getTrafficBytes(count) {
  return CLOCK_BYTES + count * VEHICLE_BYTES;
}

// The first place along the road that can be sent, and the metres between two of them.
function getScale(road) {
  const { southEnd, northEnd } = getEnds(road);
  const from = southEnd - PAST_THE_END;
  return { from, step: (northEnd + PAST_THE_END - from) / MOST_IN_TWO_BYTES };
}

// A number as a whole number of steps that fits in one byte with a sign.
function toByte(value, step) {
  return clamp(Math.round(value / step), -MOST_IN_BYTE, MOST_IN_BYTE);
}

// How fast a vehicle rolls over the road, below 0 when it goes backwards. This is what it did in its
// last step, because one that is held up by another may not get as far as its speed says.
function getRolling({ distance, previous, direction, heading, speed, travelled }) {
  // Just put at the start of the road, so it has not driven a step yet.
  if (distance === previous.distance && travelled === previous.travelled) return speed;
  const metres = ((distance - previous.distance) * direction) / Math.cos(heading);
  return metres / PHYSICS.timestep;
}

// Everything about the traffic that changes, as bytes.
export function packTraffic(traffic, road) {
  const { from, step } = getScale(road);
  const bytes = new Uint8Array(getTrafficBytes(traffic.vehicles.length));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, Math.round(traffic.getTime() * 1000));
  traffic.vehicles.forEach((vehicle, i) => {
    const at = CLOCK_BYTES + i * VEHICLE_BYTES;
    const place = Math.round((vehicle.distance - from) / step);
    const signal = (vehicle.horn?.signal ?? 0) + 1;
    view.setUint16(at, clamp(place, 0, MOST_IN_TWO_BYTES));
    view.setInt16(at + 2, Math.round(vehicle.offset / OFFSET_STEP));
    view.setInt8(at + 4, toByte(getRolling(vehicle), ROLLING_STEP));
    view.setInt8(at + 5, toByte(vehicle.heading, HEADING_STEP));
    view.setInt8(at + 6, toByte(vehicle.turnRate, TURN_RATE_STEP));
    view.setUint8(
      at + 7,
      (vehicle.isAway ? AWAY : 0) |
        (vehicle.crash ? CRASHED : 0) |
        (signal << SIGNAL_SHIFT)
    );
  });
  return bytes;
}

// Reads what `packTraffic` made for `count` vehicles, as { time, vehicles }, or null if it is for
// other traffic than this page has.
export function readTraffic(bytes, road, count) {
  if (bytes.byteLength !== getTrafficBytes(count)) return null;
  const { from, step } = getScale(road);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const vehicles = Array.from({ length: count }, (_, i) => {
    const at = CLOCK_BYTES + i * VEHICLE_BYTES;
    const flags = view.getUint8(at + 7);
    return {
      distance: from + view.getUint16(at) * step,
      offset: view.getInt16(at + 2) * OFFSET_STEP,
      rolling: view.getInt8(at + 4) * ROLLING_STEP,
      heading: view.getInt8(at + 5) * HEADING_STEP,
      turnRate: view.getInt8(at + 6) * TURN_RATE_STEP,
      isAway: (flags & AWAY) > 0,
      isCrashed: (flags & CRASHED) > 0,
      signal: (flags >> SIGNAL_SHIFT) - 1
    };
  });
  return { time: view.getUint32(0) / 1000, vehicles };
}
