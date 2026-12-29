import { LYING_BIKE, PHYSICS } from '../../../shared/config.js';
import { getVehicleNumbers } from '../../../shared/vehicles.js';
import { getDirections } from '../../../shared/traffic/impact.js';
import { interpolateState } from '../../rickshaw/interpolateState.js';
import { createSuspension } from '../../rickshaw/suspension.js';

// Metres from the middle of a rival within which something on the road can lift one of its wheels.
const REACH = 4;
// Seconds after which its springs are at rest again.
const SETTLED = 2;

// How the `vehicle` of a rival rocks as it drives over whatever lies on the road. The room only says where a rival is, so
// each page works that out by itself.
export function createRivalBumps(vehicle) {
  const suspension = createSuspension({}, getVehicleNumbers(vehicle));
  let last = null;
  let settlingFor = 0;
  // Whether it came fast enough for its wheels to climb a bike. Otherwise that stops it.
  let isClimbing = false;

  // How fast it comes up to a bike { velocity }, which may still be sliding.
  function getClosing({ yaw, speed }, { velocity = { x: 0, z: 0 } }) {
    const { forward } = getDirections(yaw);
    return Math.abs(speed - velocity.x * forward.x - velocity.z * forward.z);
  }

  // Call once per frame with its driving state and everything that `lies` there, as for suspension.js and with the
  // `velocity` { x, z } of a bike that slides. Returns how to draw it, or null if nothing lifts it.
  function update(rival, lies, dt) {
    const { x, z, yaw } = rival;
    // Speeding up, braking and bends would rock it as unevenly as the news of them comes in.
    const state = { x, y: 0, z, yaw, speed: 0, steer: 0, tilt: 0 };
    const from = last ?? state;
    last = state;
    const reached = lies.filter((lying) => Math.hypot(lying.x - x, lying.z - z) < REACH);
    const bikes = reached.filter(({ isBike }) => isBike);
    const isFast = bikes.some(
      (bike) => getClosing(rival, bike) >= LYING_BIKE.leastClosing
    );
    isClimbing = bikes.length > 0 && (isClimbing || isFast);
    const near = isClimbing ? reached : reached.filter(({ isBike }) => !isBike);
    if (near.length > 0) settlingFor = SETTLED;
    if (settlingFor <= 0) return null;
    settlingFor -= dt;
    const steps = Math.max(1, Math.round(dt / PHYSICS.timestep));
    for (let i = 1; i <= steps; i++)
      suspension.update(interpolateState(from, state, i / steps), near, dt / steps);
    const bump = suspension.read(1);
    if (settlingFor <= 0) suspension.reset();
    return bump;
  }

  return { update };
}
