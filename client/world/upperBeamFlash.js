import { UPPER_BEAM } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';

// Seconds in which the filament cools down.
const FADE = 0.15;

// The upper beam of one vehicle, which comes on at once, stays on for a moment and fades quickly.
export function createUpperBeamFlash() {
  let sinceStart = Infinity;

  return {
    start: () => (sinceStart = 0),
    stop: () => (sinceStart = Infinity),
    update: (dt) => (sinceStart += dt),
    // How bright it is now, from 0 to 1.
    getStrength: () => clamp(1 - (sinceStart - UPPER_BEAM.time) / FADE, 0, 1)
  };
}
