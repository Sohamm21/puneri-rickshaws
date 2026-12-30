import * as THREE from 'three';
import { box } from '../../geometry.js';
import { createCrashGuard, createEngine, createExhaust } from '../engine.js';
import { createFillerCap } from '../fillerCap.js';
import {
  createFrame,
  createRearEnd,
  createRearMudguard,
  createShocks
} from '../frame.js';
import { createFrontPlate, createRearPlate, createTankFlashes } from '../labels.js';
import {
  createBlock,
  createDrum,
  createHull,
  createPatch,
  createPipe,
  SIDES
} from '../shapes.js';
import { createBarAndMirrors, createFork, createFrontIndicators } from '../steering.js';
import {
  createClocks,
  createCushion,
  createKneePads,
  createLine,
  createPlateHolder,
  createRunningGear,
  range
} from './parts.js';

// A commuter of the nineties that has seen everything: square tank, square lamp, a flat seat with tape on it, a guard for
// saris and a rack with a bundle.

const TANK = createHull(
  [
    [-0.412, 0.1, 0.8, 0.925],
    [-0.38, 0.138, 0.765, 0.968],
    [-0.2, 0.146, 0.745, 0.985],
    [0.0, 0.13, 0.745, 0.968],
    [0.085, 0.108, 0.757, 0.905],
    [0.1, 0.09, 0.77, 0.85]
  ],
  0.3
);
const SEAT = [
  [0.075, 0.09, 0.78, 0.832],
  [0.1, 0.128, 0.775, 0.838],
  [0.3, 0.138, 0.778, 0.842],
  [0.42, 0.136, 0.785, 0.862],
  [0.53, 0.13, 0.795, 0.886],
  [0.72, 0.12, 0.81, 0.896],
  [0.88, 0.1, 0.83, 0.9],
  [0.905, 0.07, 0.845, 0.89]
];
const SEAT_SURFACE = createHull(SEAT, 0.34);
const TAIL = createHull(
  [
    [0.12, 0.118, 0.7, 0.785],
    [0.5, 0.124, 0.71, 0.812],
    [0.8, 0.108, 0.735, 0.835],
    [0.955, 0.09, 0.755, 0.845]
  ],
  0.25
);
// A plain long tube, narrow at both ends.
const SILENCER = [
  [0.0175, 0],
  [0.042, 0.07],
  [0.044, 0.09],
  [0.0455, 0.42],
  [0.02, 0.477],
  [0.018, 0.482],
  [0.015, 0.45],
  [0, 0.45]
];
const FRONT_PLATE = { y: 0.752, z: -0.632 };
const LAMP = { y: 0.915, z: -0.625 };
const TAPE = { colour: 0x8f9290, finish: [0.42, 0.35] };

// Square lamp in a square bowl.
function createSquareLamp() {
  const { y, z } = LAMP;
  return {
    gloss: [
      createBlock(0.205, 0.158, 0.085, 0, y, z + 0.062),
      createBlock(0.15, 0.115, 0.06, 0, y, z + 0.125)
    ],
    chrome: [createBlock(0.212, 0.165, 0.024, 0, y, z + 0.014)],
    dark: [box(0.186, 0.139, 0.004, 0, y, z)],
    lamp: [createBlock(0.178, 0.13, 0.016, 0, y, z)],
    black: SIDES.map((side) =>
      createPipe(
        [
          [side * 0.095, y - 0.01, -0.45],
          [side * 0.112, y, z + 0.075]
        ],
        0.0095
      )
    )
  };
}

// Square panel on each side, with a slot for air and a knob.
function createSidePanels() {
  const { panels, slots, knobs } = {
    panels: SIDES.map((side) =>
      createBlock(0.026, 0.19, 0.27, side * 0.112, 0.655, 0.21)
    ),
    slots: SIDES.flatMap((side) =>
      range(3).map((i) => box(0.004, 0.007, 0.13, side * 0.1255, 0.69 + i * 0.016, 0.22))
    ),
    knobs: SIDES.map((side) =>
      createDrum(
        0.013,
        ...[side * 0.124, side * 0.133].sort((a, b) => a - b),
        10,
        0.002
      ).translate(0, 0.6, 0.29)
    )
  };
  return { gloss: panels, dark: slots, steel: knobs };
}

// Bars beside the rear wheel on the left that keep the end of a sari out of it.
function createSariGuard() {
  const x = -0.165;
  const bars = range(4).map((i) =>
    createPipe(
      [
        [x, 0.625 - i * 0.055, 0.45 + i * 0.012],
        [x, 0.625 - i * 0.055, 0.85 - i * 0.03]
      ],
      0.0042,
      { sides: 5 }
    )
  );
  const frame = createPipe(
    [
      [x, 0.7, 0.43],
      [x, 0.68, 0.88],
      [x, 0.55, 0.87],
      [x, 0.41, 0.74],
      [x, 0.4, 0.52],
      [x, 0.55, 0.43],
      [x, 0.7, 0.43]
    ],
    0.0075,
    { sides: 6, steps: 3 }
  );
  const holders = [0.5, 0.8].map((z) =>
    createPipe(
      [
        [-0.1, 0.74, z],
        [x, 0.685, z]
      ],
      0.0065,
      { sides: 5 }
    )
  );
  return { steel: [frame, ...bars, ...holders] };
}

// Rack behind the seat.
function createRack() {
  const y = 0.905;
  return {
    steel: [
      createPipe(
        [
          [-0.1, 0.8, 0.84],
          [-0.112, y - 0.01, 0.92],
          [-0.105, y, 1.08],
          [0.105, y, 1.08],
          [0.112, y - 0.01, 0.92],
          [0.1, 0.8, 0.84]
        ],
        0.0075,
        { sides: 6, steps: 3 }
      ),
      ...range(3).map((i) => box(0.21, 0.006, 0.014, 0, y, 0.945 + i * 0.05)),
      ...SIDES.map((side) =>
        createPipe(
          [
            [side * 0.1, y, 1.04],
            [side * 0.085, 0.8, 0.93]
          ],
          0.006,
          { sides: 5 }
        )
      )
    ]
  };
}

// A rolled sack on the rack, tied with rope.
function createBundle() {
  const middle = { y: 0.962, z: 1.0 };
  const ring = (x, radius, thickness) =>
    new THREE.TorusGeometry(radius, thickness, 5, 16)
      .rotateY(Math.PI / 2)
      .translate(x, middle.y, middle.z);
  const outline = [
    [0.001, -0.17],
    [0.03, -0.172],
    [0.05, -0.155],
    [0.054, -0.1],
    [0.047, -0.062],
    [0.055, -0.02],
    [0.052, 0.03],
    [0.046, 0.062],
    [0.055, 0.1],
    [0.049, 0.155],
    [0.028, 0.175],
    [0.001, 0.17]
  ].map(([radius, along]) => new THREE.Vector2(radius, along));
  return [
    {
      geometry: new THREE.LatheGeometry(outline, 14)
        .rotateZ(Math.PI / 2)
        .translate(0, middle.y, middle.z),
      colour: 0x8a7a55,
      finish: [0.97, 0]
    },
    ...[-0.062, 0.062].map((x) => ({
      geometry: ring(x, 0.049, 0.0055),
      colour: 0x3f4d6b,
      finish: [0.95, 0]
    }))
  ];
}

export function createOldBody() {
  const cushion = createCushion(SEAT, {
    roundness: 0.34,
    seams: [0.3, 0.42, 0.54, 0.66],
    rows: 14
  });
  const tape = [
    [-0.75, 0.55, 0.44, 0.53],
    [-0.5, 0.8, 0.6, 0.66]
  ].map(([left, right, from, to]) => ({
    geometry: createPatch(SEAT_SURFACE, {
      across: [left, right],
      along: [from, to],
      steps: [12, 2],
      lift: 0.004
    }),
    ...TAPE
  }));
  return {
    ...createRunningGear({
      wheels: 'wire',
      hasDrum: true,
      frontMudguard: { halfWidth: 0.074, from: 0.5, to: 2.8, steps: 18, depth: 0.045 }
    }),
    bodywork: [
      {
        gloss: [
          createPatch(TANK, { steps: [28, 14] }),
          createPatch(TAIL, { steps: [16, 8] }),
          createRearMudguard({
            radius: 0.395,
            halfWidth: 0.082,
            from: 0.8,
            to: 2.68,
            steps: 16,
            depth: 0.045
          })
        ],
        rubber: createKneePads(TANK, [0.56, 0.88]),
        body: SIDES.map((side) =>
          createPatch(TANK, {
            across: [side * 0.88, side * 0.94],
            along: [0.08, 0.92],
            steps: [2, 10],
            lift: 0.003
          })
        ),
        chrome: SIDES.map((side) => createLine(SEAT_SURFACE, side * 0.93, [0.04, 0.96])),
        tailLamp: [createBlock(0.13, 0.062, 0.04, 0, 0.802, 0.975)],
        steel: [createBlock(0.142, 0.073, 0.024, 0, 0.802, 0.962)]
      },
      createFillerCap(TANK, 18),
      cushion,
      createSidePanels(),
      createSariGuard(),
      createRack(),
      ...createEngine({ lean: 0.42, fins: 6 }),
      createExhaust(SILENCER),
      createCrashGuard(),
      createFrame(),
      createShocks(),
      createRearEnd(null)
    ],
    steering: [
      ...createFork('boots'),
      createSquareLamp(),
      createClocks(),
      createPlateHolder(FRONT_PLATE),
      ...createBarAndMirrors(),
      createFrontIndicators(2)
    ],
    details: {
      body: [
        ...tape,
        ...createBundle(),
        // The left panel comes off another bike.
        {
          geometry: createBlock(0.03, 0.193, 0.273, -0.1125, 0.655, 0.21),
          colour: 0x8c4a33,
          finish: [0.75, 0],
          wear: 0.8
        }
      ],
      steering: [
        {
          geometry: box(0.03, 0.17, 0.004, -0.055, LAMP.y, LAMP.z - 0.0085),
          ...TAPE
        }
      ]
    },
    labels: {
      body: [
        ...createTankFlashes(TANK, { across: [0.72, 0.42], along: [0.17, 0.52] }),
        createRearPlate()
      ],
      steering: [createFrontPlate(FRONT_PLATE)]
    },
    headlamp: LAMP,
    tailLamp: { y: 0.802, z: 1.0 }
  };
}
