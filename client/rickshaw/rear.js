import { EXHAUST } from '../../shared/config.js';
import { box, roundedEnd, tube } from '../geometry.js';

// All sizes are in metres. x is right, y is up and -z is the front.
const SIDES = [-1, 1];
const LAMP = { x: 0.43, y: 0.685, width: 0.085, z: 1.3 };
// The middle of the red part on both sides, for the glow in tailGlow.js.
export const TAIL_LAMPS = SIDES.map((side) => ({
  x: side * LAMP.x,
  y: LAMP.y + 0.043,
  z: LAMP.z + 0.03
}));

// One row of louvres in a dark opening, between two heights.
function createLouvres(bottomY, topY, count) {
  const height = topY - bottomY;
  const slats = Array.from({ length: count }, (_, i) =>
    box(0.55, 0.014, 0.03, 0, 0, 0)
      .rotateX(0.5)
      .translate(0, bottomY + ((i + 0.5) / count) * height, 1.306)
  );
  const frame = [bottomY, topY].map((y) => box(0.6, 0.016, 0.03, 0, y, 1.307));
  const ends = SIDES.map((side) =>
    box(0.016, height, 0.03, side * 0.292, bottomY + height / 2, 1.307)
  );
  return {
    trim: [box(0.58, height, 0.01, 0, bottomY + height / 2, 1.298)],
    paint: [...slats, ...frame, ...ends]
  };
}

// Tall lamp: red on top, white in the middle, which is in decals.js, and orange below.
function createLamp(side) {
  const { x, y, width, z } = LAMP;
  return {
    trim: [box(width + 0.024, 0.224, 0.03, side * x, y, z)],
    tailLight: [box(width, 0.115, 0.03, side * x, y + 0.043, z + 0.012)],
    indicator: [box(width, 0.04, 0.03, side * x, y - 0.08, z + 0.012)]
  };
}

// Panel over the engine, with its grille, lamps, bumper strip, mudflaps and exhaust.
export function createRear() {
  const engineCover = roundedEnd([
    { y: 0.4, halfWidth: 0.6, sideZ: 1.15, endZ: 1.27 },
    { y: 0.44, halfWidth: 0.62, sideZ: 1.15, endZ: 1.295 },
    { y: 0.62, halfWidth: 0.632, sideZ: 1.15, endZ: 1.3 },
    { y: 0.8, halfWidth: 0.625, sideZ: 1.15, endZ: 1.295 },
    { y: 0.835, halfWidth: 0.61, sideZ: 1.15, endZ: 1.28 }
  ]);
  const bumper = roundedEnd([
    { y: 0.32, halfWidth: 0.6, sideZ: 1.255, endZ: 1.3 },
    { y: 0.335, halfWidth: 0.63, sideZ: 1.255, endZ: 1.325 },
    { y: 0.4, halfWidth: 0.635, sideZ: 1.255, endZ: 1.33 },
    { y: 0.415, halfWidth: 0.61, sideZ: 1.255, endZ: 1.31 },
    { y: 0.416, halfWidth: 0.5, sideZ: 1.255, endZ: 1.27 }
  ]);
  // Bent out below the bumper. Smoke comes from its end.
  const { across, height, back } = EXHAUST.pipe;
  const exhaustPipe = tube(
    [
      [across, 0.33, 1.05],
      [across, height + 0.02, 1.2],
      [across, height, back]
    ],
    0.028
  );
  const mudflaps = SIDES.map((side) => box(0.15, 0.2, 0.012, side * 0.56, 0.24, 1.27));

  return [
    {
      paint: [engineCover],
      yellow: [bumper],
      trim: [exhaustPipe, ...mudflaps, box(0.13, 0.05, 0.03, 0, 0.69, 1.318)]
    },
    createLouvres(0.6, 0.79, 6),
    createLouvres(0.465, 0.565, 3),
    ...SIDES.map(createLamp)
  ];
}
