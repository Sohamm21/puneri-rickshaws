import { angleDifference, clamp } from '../math.js';
import { getVisibility } from './fallenPerson.js';

// How the server tells the pages where the people are who cross the road: 6 bytes for each, in the
// order of `crossers`. How they look is not sent, because that is the same on every page.
const CROSSER_BYTES = 6;
// What one step stands for: metres, metres a second and radians.
const PLACE_STEP = 0.06;
const SPEED_STEP = 0.025;
const TURN_STEP = Math.PI / 127;
const MOST_IN_BYTE = 127;
const FALLEN = 1;
const GONE = 2;
// The arm they stretch out, from -1 to 1, is kept above the other two.
const ARM_SHIFT = 2;

// A number as a whole number of steps that fits in one byte with a sign.
function toByte(value, step) {
  return clamp(Math.round(value / step), -MOST_IN_BYTE, MOST_IN_BYTE);
}

// Everything about the people that changes, as bytes. How far along the road they are is counted
// from where they cross, which they never leave far behind.
export function packCrossers(crossers) {
  const bytes = new Uint8Array(crossers.length * CROSSER_BYTES);
  const view = new DataView(bytes.buffer);
  crossers.forEach((crosser, i) => {
    const { distance, home, offset, velocity, turn, fall, handChoice } = crosser;
    const at = i * CROSSER_BYTES;
    view.setInt8(at, toByte(distance - home, PLACE_STEP));
    view.setInt8(at + 1, toByte(offset, PLACE_STEP));
    view.setInt8(at + 2, toByte(velocity.across, SPEED_STEP));
    view.setInt8(at + 3, toByte(velocity.along, SPEED_STEP));
    view.setInt8(at + 4, toByte(angleDifference(0, turn), TURN_STEP));
    const isGone = fall !== null && getVisibility(fall) === 0;
    view.setUint8(
      at + 5,
      (fall ? FALLEN : 0) | (isGone ? GONE : 0) | ((handChoice.side + 1) << ARM_SHIFT)
    );
  });
  return bytes;
}

// Reads what `packCrossers` made for these `crossers`, or returns null if it is for other people.
export function readCrossers(bytes, crossers) {
  if (bytes.byteLength !== crossers.length * CROSSER_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return crossers.map(({ home }, i) => {
    const at = i * CROSSER_BYTES;
    const flags = view.getUint8(at + 5);
    return {
      distance: home + view.getInt8(at) * PLACE_STEP,
      offset: view.getInt8(at + 1) * PLACE_STEP,
      velocity: {
        across: view.getInt8(at + 2) * SPEED_STEP,
        along: view.getInt8(at + 3) * SPEED_STEP
      },
      turn: view.getInt8(at + 4) * TURN_STEP,
      isFallen: (flags & FALLEN) > 0,
      isGone: (flags & GONE) > 0,
      arm: (flags >> ARM_SHIFT) - 1
    };
  });
}
