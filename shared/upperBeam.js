import { UPPER_BEAM } from './config.js';
import { angleDifference } from './math.js';
import { getDirections } from './traffic/impact.js';

// The lamp of one driver, which needs a pause after each flash and blows its bulb after too many of them. With `slack`
// it allows so many seconds less, for the server. All times are in seconds on one clock.
export function createBeamLamp({ slack = 0 } = {}) {
  const { pause, bulb } = UPPER_BEAM;
  let flashes = [];
  let readyAt = -Infinity;
  const isReady = (now) => now >= readyAt;

  // Uses the lamp. Returns null if it is not ready, or how long it needs now and whether that was too much for the bulb.
  function flash(now) {
    if (!isReady(now)) return null;
    flashes = [...flashes.filter((time) => now - time < bulb.window - slack), now];
    const isBlown = flashes.length >= bulb.flashes;
    // The new bulb knows nothing of the old one.
    if (isBlown) flashes = [];
    const wait = isBlown ? bulb.wait : pause;
    readyAt = now + wait - slack;
    return { wait, isBlown };
  }

  return { isReady, flash };
}

// How far a vehicle with this `yaw` is turned away from the way { x, z }, in radians and never below 0.
function getTurnAway(yaw, { x, z }) {
  return Math.abs(angleDifference(yaw, Math.atan2(-x, -z)));
}

// How the upper beam of the vehicle `source` reaches the driver of `rival`, both { x, z, yaw, halfLength }: 'front'
// for somebody who faces the light, 'mirrors' for somebody who drives ahead the same way, and null for everybody else.
// `getClearDistance` is that of createClearDistance in street/outlines.js.
export function getBeamSide(source, rival, getClearDistance) {
  const { forward } = getDirections(source.yaw);
  const lamp = {
    x: source.x + forward.x * source.halfLength,
    z: source.z + forward.z * source.halfLength
  };
  const apart = { x: rival.x - lamp.x, z: rival.z - lamp.z };
  const distance = Math.hypot(apart.x, apart.z);
  if (distance > UPPER_BEAM.reach) return null;
  if (getTurnAway(source.yaw, apart) > UPPER_BEAM.halfAngle) return null;
  const turnAway = getTurnAway(rival.yaw, apart);
  const isFacing = Math.PI - turnAway <= UPPER_BEAM.facing;
  if (!isFacing && turnAway > UPPER_BEAM.facing) return null;
  // Last, because it looks at every building nearby.
  const way = [apart.x / distance, apart.z / distance];
  if (getClearDistance(lamp.x, lamp.z, ...way) < distance) return null;
  return isFacing ? 'front' : 'mirrors';
}
