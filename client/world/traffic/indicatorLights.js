import * as THREE from 'three';
import { getPlacementMatrix } from '../../geometry.js';
import { createGlowPoints } from '../glowPoints.js';

const COLOUR = 0xff9a1f;
const GLOW_SIZE = 0.8;
// Seconds for one blink, and the share of it that the lamp is lit.
const BLINK_TIME = 0.72;
const LIT_SHARE = 0.55;

// Whether the lamp of a vehicle is lit at this point of its blinking. Each one keeps its own time.
export function isLit(time, { look }) {
  return (time / BLINK_TIME + look) % 1 < LIT_SHARE;
}

// The blinking indicators of up to `count` vehicles.
export function createIndicatorLights(count) {
  // One lamp at the front and one at the back.
  const places = Array.from({ length: count * 2 }, () => new THREE.Vector3());
  const glow = createGlowPoints({
    count: places.length,
    colour: COLOUR,
    size: GLOW_SIZE
  });
  let time = 0;

  // `signalling` lists the vehicles that want to turn, as { vehicle, place, lamps, side },
  // where `place` is how the vehicle is drawn, `lamps` are those of its model and `side` is 1 for
  // right, -1 for left and 0 for both, as hazard lights.
  function update(signalling, frameTime) {
    time += frameTime;
    let drawn = 0;
    for (const { vehicle, place, lamps, side } of signalling) {
      if (!isLit(time, vehicle)) continue;
      const matrix = getPlacementMatrix(place);
      for (const lamp of lamps) {
        if (lamp[0] * side < 0) continue;
        places[drawn++].fromArray(lamp).applyMatrix4(matrix);
      }
    }
    glow.show(places, drawn);
  }

  return { points: glow.points, update };
}
