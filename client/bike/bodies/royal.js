import * as THREE from 'three';
import { createGrabRail } from '../bodywork.js';
import { createCrashGuard, createEngine, createExhaust } from '../engine.js';
import { createFillerCap } from '../fillerCap.js';
import {
  createFrame,
  createRearEnd,
  createRearMudguard,
  createShocks
} from '../frame.js';
import { createFrontPlate, createRearPlate, createTankFlashes } from '../labels.js';
import { WHEEL_RADIUS } from '../measures.js';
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
  createStripe,
  range
} from './parts.js';

// A heavy cruiser as they were built long ago: a tank like a drop, wide mudguards, wheels with wires, round boxes
// at its sides and a saddle on springs.

export const TANK = createHull(
  [
    [-0.412, 0.05, 0.855, 0.9],
    [-0.37, 0.118, 0.795, 0.962],
    [-0.27, 0.156, 0.75, 1.008],
    [-0.15, 0.152, 0.732, 0.998],
    [-0.03, 0.115, 0.738, 0.943],
    [0.055, 0.07, 0.758, 0.882],
    [0.105, 0.03, 0.785, 0.845]
  ],
  0.84
);
const SADDLE = [
  [0.03, 0.045, 0.79, 0.83],
  [0.08, 0.11, 0.783, 0.838],
  [0.2, 0.158, 0.78, 0.838],
  [0.33, 0.168, 0.785, 0.843],
  [0.41, 0.142, 0.795, 0.866],
  [0.445, 0.07, 0.81, 0.858]
];
const PILLION = [
  [0.475, 0.06, 0.81, 0.865],
  [0.515, 0.115, 0.805, 0.889],
  [0.66, 0.126, 0.812, 0.897],
  [0.8, 0.112, 0.82, 0.902],
  [0.88, 0.05, 0.83, 0.888]
];
const PILLION_SURFACE = createHull(PILLION, 0.55);
const BOX = { y: 0.655, z: 0.205, radius: 0.088, out: 0.128 };
// Thicker at the front, and slimmer towards its end.
const SILENCER = [
  [0.016, 0],
  [0.03, 0.03],
  [0.046, 0.1],
  [0.0475, 0.2],
  [0.047, 0.42],
  [0.042, 0.465],
  [0.03, 0.482],
  [0.026, 0.45],
  [0, 0.45]
];
const FRONT_PLATE = { y: 0.752, z: -0.632 };
const LAMP = { y: 0.915, z: -0.668, radius: 0.092 };
const BRASS = { colour: 0xb98a3c, finish: [0.24, 1] };

// Springs below the saddle.
function createSprings() {
  return SIDES.flatMap((side) =>
    range(5).map((i) =>
      new THREE.TorusGeometry(0.021, 0.0045, 3, 9)
        .rotateX(Math.PI / 2)
        .translate(side * 0.098, 0.712 + i * 0.0165, 0.375)
    )
  );
}

// A round tin box on each side, with a ring and a lock.
function createSideBoxes() {
  const { y, z, radius, out } = BOX;
  const drum = (size, from, to, segments, bevel) =>
    SIDES.map((side) =>
      createDrum(
        size,
        ...[side * from, side * to].sort((a, b) => a - b),
        segments,
        bevel
      ).translate(0, y, z)
    );
  return {
    gloss: drum(radius, 0.05, out, 18, 0.014),
    steel: [
      ...drum(radius * 0.8, out - 0.001, out + 0.003, 22),
      ...drum(0.012, out, out + 0.01, 8)
    ],
    black: drum(radius * 0.4, 0, 0.055, 12)
  };
}

// The painted middle of each box, inside its ring.
const createBoxFaces = () => ({
  gloss: SIDES.map((side) =>
    createDrum(
      BOX.radius * 0.71,
      ...[side * (BOX.out + 0.001), side * (BOX.out + 0.006)].sort((a, b) => a - b),
      22
    ).translate(0, BOX.y, BOX.z)
  )
});

// Mudguard over the rear wheel, with a gold line along both edges.
function createWideMudguard() {
  const mudguard = {
    radius: 0.388,
    halfWidth: 0.1,
    from: 0.62,
    to: 2.72,
    steps: 14,
    depth: 0.075
  };
  return {
    gloss: [createRearMudguard(mudguard)],
    metalDark: SIDES.map((side) =>
      createPipe(
        [
          [side * 0.1, 0.56, 0.84],
          [side * 0.115, 0.44, 0.76],
          [side * 0.115, 0.32, 0.655]
        ],
        0.006,
        { sides: 6 }
      )
    )
  };
}

const createBell = () =>
  new THREE.LatheGeometry(
    [
      [0.001, 0.03],
      [0.018, 0.026],
      [0.028, 0.012],
      [0.031, 0],
      [0.03, -0.004]
    ].map(([radius, up]) => new THREE.Vector2(radius, up)),
    16
  ).translate(-0.17, 1.075, -0.405);

export function createRoyalBody() {
  return {
    ...createRunningGear({
      wheels: 'wire',
      hasDrum: true,
      frontMudguard: {
        radius: WHEEL_RADIUS + 0.03,
        halfWidth: 0.083,
        from: 0.42,
        to: 2.86,
        steps: 16,
        depth: 0.07
      }
    }),
    bodywork: [
      { gloss: [createPatch(TANK, { steps: [20, 13] })] },
      createFillerCap(TANK, 18),
      createCushion(SADDLE, { rows: 9 }),
      createCushion(PILLION, { rows: 9 }),
      { chrome: createSprings() },
      createSideBoxes(),
      createBoxFaces(),
      createWideMudguard(),
      createGrabRail(),
      ...createEngine({ lean: 0.12, girth: 1.2, fins: 9 }),
      createExhaust(SILENCER),
      createCrashGuard(),
      createFrame(),
      createShocks(),
      createRearEnd(null),
      createRoundTailLamp({ y: 0.785, z: 1.005, radius: 0.038 })
    ],
    steering: [
      ...createFork('tubes'),
      createRoundLamp({ ...LAMP, hasPeak: true }),
      createClocks(),
      createPlateHolder(FRONT_PLATE),
      ...createBarAndMirrors(),
      createFrontIndicators(2)
    ],
    details: {
      body: SIDES.flatMap((side) => [
        { geometry: createLine(TANK, side * 0.98, [0.05, 0.93], 0.004), ...BRASS },
        {
          geometry: createStripe(PILLION_SURFACE, [side * 0.84, side * 0.9], {
            along: [0.1, 0.92],
            lift: 0.003
          }),
          ...BRASS
        }
      ]),
      steering: [
        { geometry: createBell(), ...BRASS },
        {
          geometry: createDrum(0.008, -0.18, -0.16, 8).translate(0, 1.066, -0.4),
          ...BRASS
        }
      ]
    },
    labels: {
      body: [
        ...createTankFlashes(TANK, { across: [0.6, 0.33], along: [0.3, 0.6] }),
        createRearPlate()
      ],
      steering: [createFrontPlate(FRONT_PLATE)]
    },
    headlamp: LAMP,
    tailLamp: { y: 0.785, z: 1.02 }
  };
}
