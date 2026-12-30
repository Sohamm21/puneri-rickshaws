import { createEngine, createExhaust, turnOnPipe } from '../engine.js';
import { createFillerCap } from '../fillerCap.js';
import {
  createFrame,
  createRearEnd,
  createRearMudguard,
  createShocks
} from '../frame.js';
import { createFrontPlate, createRearPlate, createTankFlashes } from '../labels.js';
import { createDrum, createHull, createPatch, createPipe, SIDES } from '../shapes.js';
import { createBarAndMirrors, createFork, createFrontIndicators } from '../steering.js';
import {
  createClocks,
  createCushion,
  createLine,
  createRoundLamp,
  createRoundTailLamp,
  createPlateHolder,
  createRunningGear,
  range
} from './parts.js';

// A café racer: a long, low tank, one round lamp, a flat stitched seat that ends in a hump, and hardly any mudguards.

export const TANK = createHull(
  [
    [-0.43, 0.075, 0.815, 0.9],
    [-0.385, 0.122, 0.775, 0.955],
    [-0.27, 0.142, 0.75, 0.975],
    [-0.1, 0.134, 0.745, 0.966],
    [0.02, 0.112, 0.75, 0.93],
    [0.085, 0.082, 0.77, 0.865],
    [0.1, 0.05, 0.785, 0.84]
  ],
  0.5
);
const SEAT = [
  [0.075, 0.07, 0.785, 0.832],
  [0.11, 0.125, 0.776, 0.838],
  [0.3, 0.138, 0.78, 0.842],
  [0.42, 0.138, 0.79, 0.862],
  [0.53, 0.134, 0.8, 0.887],
  [0.72, 0.126, 0.815, 0.897],
  [0.85, 0.11, 0.83, 0.9]
];
const HUMP = createHull(
  [
    [0.83, 0.108, 0.795, 0.885],
    [0.865, 0.122, 0.79, 0.945],
    [0.93, 0.118, 0.795, 0.968],
    [1.0, 0.094, 0.815, 0.945],
    [1.035, 0.05, 0.84, 0.915]
  ],
  0.55
);
const LOWER = createHull(
  [
    [0.1, 0.09, 0.73, 0.79],
    [0.4, 0.118, 0.735, 0.8],
    [0.7, 0.11, 0.765, 0.825],
    [0.9, 0.095, 0.785, 0.84]
  ],
  0.4
);
// The oval plate where a racer has its number.
export const PLATE = { y: 0.64, z: 0.2, halfWidth: 0.115, halfHeight: 0.085, out: 0.118 };
// Opens towards its end.
const SILENCER = [
  [0.0175, 0],
  [0.022, 0.12],
  [0.03, 0.22],
  [0.0475, 0.39],
  [0.0475, 0.43],
  [0.03, 0.48],
  [0.026, 0.45],
  [0, 0.45]
];
const FRONT_PLATE = { y: 0.752, z: -0.632 };
const LAMP = { y: 0.915, z: -0.655, radius: 0.09 };
const LIGHT = { colour: 0xffb347, finish: [0.25, 0, 2.4] };

// The oval plates on both sides, with a rim.
function createOvals() {
  const { y, z, halfWidth, halfHeight, out } = PLATE;
  const oval = (side, grow, from, to) =>
    createDrum(1, ...[side * from, side * to].sort((a, b) => a - b), 30)
      .scale(1, halfHeight + grow, halfWidth + grow)
      .translate(0, y, z);
  return {
    gloss: SIDES.map((side) => oval(side, 0, 0.09, out)),
    body: SIDES.map((side) => oval(side, 0.007, 0.088, out - 0.004)),
    black: SIDES.map((side) =>
      createDrum(
        0.012,
        ...[side * 0.05, side * 0.092].sort((a, b) => a - b),
        8
      ).translate(0, y, z)
    )
  };
}

// Tape against the heat round the pipe in front of the engine.
function createWrap() {
  return {
    geometry: createPipe(
      [
        [0.045, 0.565, -0.32],
        [0.07, 0.46, -0.345],
        [0.085, 0.31, -0.3],
        [0.1, 0.22, -0.18]
      ].flatMap((point, i, all) => {
        // Every winding is a little thicker than the gap after it.
        const next = all[i + 1];
        if (!next) return [[...point, 0.0215]];
        return range(6).map((step) => [
          ...point.map((value, axis) => value + ((next[axis] - value) * step) / 6),
          step % 2 ? 0.0235 : 0.0205
        ]);
      }),
      0.021,
      { sides: 9, steps: 1 }
    ),
    colour: 0x8d8372,
    finish: [0.95, 0]
  };
}

export function createNightBody() {
  const seat = createCushion(SEAT, {
    roundness: 0.36,
    seams: range(13).map((i) => 0.17 + i * 0.062),
    rows: 14
  });
  return {
    ...createRunningGear({
      wheels: 'wire',
      frontMudguard: { halfWidth: 0.06, from: 1.15, to: 2.15, steps: 12 }
    }),
    bodywork: [
      {
        gloss: [
          createPatch(TANK, { steps: [22, 13] }),
          createPatch(HUMP, { steps: [16, 8] })
        ],
        black: [
          createPatch(LOWER, { steps: [12, 6] }),
          createRearMudguard({ radius: 0.4, halfWidth: 0.066, from: 1.35, to: 2.3 })
        ],
        // A bright pipe that ends round the lamp in the hump.
        body: [createLine(HUMP, 0.93, [0.05, 0.8]), createLine(HUMP, -0.93, [0.05, 0.8])]
      },
      createFillerCap(TANK, 18),
      seat,
      createOvals(),
      ...createEngine({ lean: 0.2, girth: 1.08 }),
      createExhaust(SILENCER),
      createFrame(),
      createShocks(),
      createRearEnd(null),
      createRoundTailLamp({ y: 0.88, z: 1.045, radius: 0.036 })
    ],
    steering: [
      ...createFork('boots'),
      createRoundLamp(LAMP),
      createClocks(),
      createPlateHolder(FRONT_PLATE),
      ...createBarAndMirrors(),
      createFrontIndicators(2)
    ],
    details: {
      body: [
        createWrap(),
        ...SIDES.map((side) => ({
          geometry: createLine(TANK, side * 0.985, [0.06, 0.92], 0.0042),
          ...LIGHT
        })),
        {
          geometry: turnOnPipe(
            [
              [0.0475, 0.385],
              [0.0495, 0.388],
              [0.0495, 0.4],
              [0.0475, 0.403]
            ],
            16
          ),
          colour: 0xa9b6c8,
          finish: [0.2, 1]
        }
      ],
      steering: []
    },
    labels: {
      body: [
        ...createTankFlashes(HUMP, { across: [0.8, 0.44], along: [0.2, 0.78] }),
        createRearPlate()
      ],
      steering: [createFrontPlate(FRONT_PLATE)]
    },
    headlamp: LAMP,
    tailLamp: { y: 0.88, z: 1.06 }
  };
}
