import { box } from '../geometry.js';
import { createHull, createNose, createPatch, createPipe, SIDES } from './shapes.js';

// Everything painted: the fuel tank, the seat with the tail behind it, and the cowl in front.

// Wide shoulders at the front, and narrow between the knees.
export const TANK = createHull(
  [
    [-0.405, 0.075, 0.83, 0.895],
    [-0.36, 0.128, 0.785, 0.95],
    [-0.26, 0.156, 0.745, 0.99],
    [-0.15, 0.15, 0.73, 0.992],
    [-0.04, 0.118, 0.735, 0.955],
    [0.05, 0.092, 0.75, 0.895],
    [0.115, 0.078, 0.775, 0.84]
  ],
  0.72
);
export const SEAT = createHull(
  [
    [0.02, 0.06, 0.785, 0.835],
    [0.1, 0.105, 0.775, 0.838],
    [0.26, 0.135, 0.775, 0.838],
    [0.4, 0.138, 0.785, 0.85],
    [0.49, 0.128, 0.8, 0.89],
    [0.66, 0.12, 0.82, 0.897],
    [0.84, 0.09, 0.84, 0.905],
    [0.9, 0.05, 0.86, 0.895]
  ],
  0.55
);
export const TAIL = createHull(
  [
    [0.26, 0.125, 0.66, 0.78],
    [0.5, 0.13, 0.715, 0.815],
    [0.76, 0.105, 0.785, 0.858],
    [0.96, 0.06, 0.835, 0.885]
  ],
  0.6
);
export const COWL = createNose(
  [
    [0.795, 0.055, -0.53, -0.585],
    [0.84, 0.105, -0.5, -0.645],
    [0.92, 0.135, -0.475, -0.675],
    [1.0, 0.145, -0.455, -0.65],
    [1.08, 0.142, -0.45, -0.595],
    [1.15, 0.115, -0.455, -0.535],
    [1.175, 0.07, -0.47, -0.51]
  ],
  0.72
);

// Tank with yellow stripes along its lower edge, and the plastic wings beside its front.
export function createTank() {
  return {
    gloss: [
      createPatch(TANK, { steps: [24, 16] }),
      ...SIDES.map((side) =>
        createPatch(TANK, {
          across: [side * 0.62, side],
          along: [0.03, 0.34],
          steps: [5, 7],
          lift: 0.017
        })
      )
    ],
    body: SIDES.map((side) =>
      createPatch(TANK, {
        across: [side * 0.93, side * 0.985],
        along: [0.36, 0.86],
        steps: [2, 8],
        lift: 0.003
      })
    ),
    metalDark: [box(0.1, 0.02, 0.36, 0, 0.775, -0.16)]
  };
}

// Long seat for two with a seam, the side panels below it and the tail with its lamp.
export function createSeatAndTail() {
  const onSeat = (along) =>
    createPatch(SEAT, {
      across: [-0.86, 0.86],
      along: [along, along + 0.012],
      steps: [14, 1],
      lift: 0.0025
    });
  return {
    seat: [createPatch(SEAT, { steps: [14, 16] })],
    dark: [0.33, 0.52, 0.66].map(onSeat),
    gloss: [
      createPatch(TAIL, { steps: [14, 10] }),
      ...SIDES.map((side) => createSidePanel(side))
    ],
    body: SIDES.map((side) =>
      createPatch(TAIL, {
        across: [side * 0.76, side * 0.9],
        along: [0.3, 0.97],
        steps: [2, 8],
        lift: 0.003
      })
    ),
    tailLamp: [
      createPatch(
        createHull(
          [
            [0.945, 0.066, 0.815, 0.888],
            [0.975, 0.06, 0.82, 0.88],
            [0.985, 0.02, 0.84, 0.86]
          ],
          0.6
        ),
        { steps: [10, 5] }
      ),
      box(0.11, 0.05, 0.01, 0, 0.845, 0.965)
    ]
  };
}

// Panel below the seat that hides the battery.
export function createSidePanel(side, lift = 0) {
  const panel = createHull(
    [
      [0.045, 0.085, 0.6, 0.78],
      [0.1, 0.112, 0.55, 0.785],
      [0.22, 0.125, 0.55, 0.785],
      [0.33, 0.118, 0.63, 0.785],
      [0.4, 0.105, 0.72, 0.785]
    ],
    0.45
  );
  return createPatch(panel, { across: [side * 0.3, side], steps: [6, 8], lift });
}

// Rail round the back of the seat for the passenger to hold.
export function createGrabRail() {
  const side = (sign) => [
    [sign * 0.115, 0.79, 0.52],
    [sign * 0.155, 0.835, 0.6],
    [sign * 0.15, 0.875, 0.8],
    [sign * 0.09, 0.9, 0.96]
  ];
  return {
    metalDark: [
      createPipe([...side(-1), ...side(1).reverse()], 0.0125, { sides: 8, steps: 4 })
    ]
  };
}

// Makes the lower corners of the headlamp round, for a share from its bottom to its top.
const roundLamp = (up) => 1 - 0.45 * (1 - up) ** 2.2 - 0.12 * up ** 6;

// Cowl with the headlamp in its lower half, a smoked screen on top and a yellow brow.
export function createCowl() {
  return {
    gloss: [
      createPatch(COWL, { along: [0, 0.72], steps: [22, 10] }),
      createPatch(COWL, {
        across: [-0.3, 0.3],
        along: [0.7, 1],
        steps: [8, 5],
        lift: 0.001
      })
    ],
    dark: [
      createPatch(COWL, {
        across: [-0.36, 0.36],
        along: [0.225, 0.44],
        steps: [10, 4],
        lift: 0.0085,
        taper: roundLamp
      }),
      createPatch(COWL, { along: [0.72, 1], steps: [18, 5], lift: 0.004 }),
      createPatch(COWL, {
        across: [-0.56, 0.56],
        along: [0.17, 0.49],
        steps: [12, 4],
        lift: 0.004,
        taper: roundLamp
      })
    ],
    // A bright reflector round the lens, with a narrow lamp below it.
    chrome: [
      createPatch(COWL, {
        across: [-0.52, 0.52],
        along: [0.2, 0.46],
        steps: [12, 4],
        lift: 0.007,
        taper: roundLamp
      })
    ],
    lamp: [
      createPatch(COWL, {
        across: [-0.32, 0.32],
        along: [0.235, 0.43],
        steps: [10, 4],
        lift: 0.011,
        taper: roundLamp
      })
    ],
    body: SIDES.map((side) =>
      createPatch(COWL, {
        across: [side * 0.62, side * 0.97],
        along: [0.5, 0.56],
        steps: [5, 1],
        lift: 0.003
      })
    )
  };
}
