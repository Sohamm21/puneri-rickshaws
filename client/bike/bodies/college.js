import { loft } from '../../geometry.js';
import { createSidePanel } from '../bodywork.js';
import { createEngine, createExhaust } from '../engine.js';
import { createFillerCap } from '../fillerCap.js';
import {
  createFrame,
  createRearEnd,
  createRearMudguard,
  createShocks
} from '../frame.js';
import {
  createCowlFlash,
  createFrontPlate,
  createRearPlate,
  createTankFlashes
} from '../labels.js';
import { createHull, createNose, createPatch, createPipe, SIDES } from '../shapes.js';
import { createBarAndMirrors, createFork, createFrontIndicators } from '../steering.js';
import {
  createCushion,
  createPlateHolder,
  createRunningGear,
  createStripe,
  range,
  RIDER_CUSHION
} from './parts.js';

// The bike of a student: wide shoulders on the tank, a pointed cowl, a tail that rises and nothing round it that a
// sporty bike does not need.

const TANK = createHull(
  [
    [-0.435, 0.08, 0.84, 0.925],
    [-0.36, 0.158, 0.77, 1.0],
    [-0.26, 0.178, 0.735, 1.028],
    [-0.16, 0.162, 0.73, 1.014],
    [-0.05, 0.12, 0.735, 0.955],
    [0.05, 0.088, 0.75, 0.888],
    [0.115, 0.075, 0.775, 0.84]
  ],
  0.58
);
// Reaches from the tank down past the engine, on both sides.
const SHROUD = createHull(
  [
    [-0.505, 0.115, 0.735, 0.79],
    [-0.44, 0.172, 0.64, 0.845],
    [-0.34, 0.19, 0.585, 0.875],
    [-0.24, 0.178, 0.6, 0.88],
    [-0.15, 0.158, 0.69, 0.865]
  ],
  0.42
);
const TAIL = createHull(
  [
    [0.24, 0.128, 0.66, 0.785],
    [0.48, 0.13, 0.735, 0.828],
    [0.74, 0.104, 0.808, 0.872],
    [0.94, 0.07, 0.862, 0.912],
    [1.02, 0.04, 0.888, 0.918]
  ],
  0.42
);
const PILLION = [
  [0.482, 0.055, 0.825, 0.872],
  [0.52, 0.112, 0.812, 0.889],
  [0.68, 0.112, 0.83, 0.898],
  [0.82, 0.088, 0.852, 0.908],
  [0.88, 0.04, 0.87, 0.9]
];
const TAIL_LAMP = createHull(
  [
    [0.985, 0.062, 0.868, 0.914],
    [1.025, 0.05, 0.876, 0.91],
    [1.032, 0.015, 0.887, 0.9]
  ],
  0.4
);
// Hangs open side up, so its "top" is below its "bottom".
const BELLY = createHull(
  [
    [-0.31, 0.04, 0.37, 0.31],
    [-0.23, 0.082, 0.37, 0.215],
    [-0.02, 0.098, 0.335, 0.17],
    [0.1, 0.094, 0.29, 0.175],
    [0.17, 0.06, 0.26, 0.2]
  ],
  0.5
);
const COWL = createNose(
  [
    [0.785, 0.04, -0.52, -0.6],
    [0.825, 0.088, -0.495, -0.665],
    [0.89, 0.132, -0.47, -0.705],
    [0.96, 0.15, -0.45, -0.672],
    [1.035, 0.14, -0.44, -0.6],
    [1.1, 0.112, -0.445, -0.545],
    [1.15, 0.065, -0.46, -0.505]
  ],
  0.85
);
// Short, and turned up at its end.
const SILENCER = [
  [0.016, 0.09],
  [0.022, 0.14],
  [0.045, 0.2],
  [0.0475, 0.23],
  [0.047, 0.44],
  [0.04, 0.478],
  [0.028, 0.482],
  [0.026, 0.45],
  [0, 0.45]
];
const WHITE = { colour: 0xe9e6dd, finish: [0.2, 0] };
const FRONT_PLATE = { y: 0.735, z: -0.625 };
const LAMP = { y: 0.872, z: -0.705 };

// Two narrow slits that look down their nose, over a round lens.
function createSharpCowl() {
  const slit = (side, lift, grow) =>
    loft(
      range(3).map((row) =>
        range(9).map((i) => {
          const share = i / 8;
          const height = (row / 2 - 0.5) * (0.055 + grow * 2) * (1 - 0.45 * share);
          const across = side * (0.1 - grow + (0.42 + grow * 2) * share);
          const [x, y, z] = COWL(across, 0.345 + share * 0.1 + height);
          return [x * (1 + lift * 2), y, z - lift];
        })
      )
    );
  const at = (across, along, lift) =>
    createPatch(COWL, { across, along, steps: [12, 4], lift });
  return {
    gloss: [createPatch(COWL, { along: [0, 0.78], steps: [24, 14] })],
    dark: [
      createPatch(COWL, { along: [0.78, 1], steps: [18, 4], lift: 0.003 }),
      at([-0.66, 0.66], [0.27, 0.5], 0.003),
      at([-0.3, 0.3], [0.1, 0.29], 0.003)
    ],
    chrome: [at([-0.2, 0.2], [0.135, 0.265], 0.005)],
    lamp: [
      ...SIDES.map((side) => slit(side, 0.007, 0)),
      at([-0.15, 0.15], [0.15, 0.25], 0.0085)
    ],
    body: SIDES.map((side) =>
      createPatch(COWL, {
        across: [side * 0.7, side * 0.98],
        along: [0.3, 0.62],
        steps: [4, 6],
        lift: 0.004
      })
    )
  };
}

// A small screen on top of the cowl with a red edge.
function createScreen() {
  const rows = range(6).map((i) => {
    const up = i / 5;
    const halfWidth = 0.112 * (1 - 0.45 * up ** 4);
    return range(9).map((column) => {
      const across = -1 + column / 4;
      return [
        across * halfWidth,
        1.085 + 0.12 * up - 0.02 * up * across ** 2,
        -0.572 + 0.055 * up + 0.08 * across ** 2
      ];
    });
  });
  const edge = [
    ...rows.map((row) => row[0]),
    ...rows[5].slice(1, -1),
    ...rows.map((row) => row[8]).reverse()
  ];
  return [
    { geometry: loft(rows), colour: 0x15171b, finish: [0.08, 0.1] },
    {
      geometry: createPipe(edge, 0.0045, { sides: 5, steps: 1 }),
      colour: 0xa9131c,
      finish: [0.2, 0]
    }
  ];
}

// The tail with a slim lamp, handles beside the seat and the long arm of the number plate.
function createTail() {
  return {
    gloss: [
      createPatch(TAIL, { steps: [16, 12] }),
      ...SIDES.map((side) => createSidePanel(side))
    ],
    body: SIDES.map((side) =>
      createPatch(TAIL, {
        across: [side * 0.78, side * 0.96],
        along: [0.35, 0.94],
        steps: [2, 9],
        lift: 0.003
      })
    ),
    dark: SIDES.flatMap((side) =>
      range(3).map((i) =>
        createPatch(TAIL, {
          across: [side * 0.6, side * 0.75],
          along: [0.62 + i * 0.05, 0.645 + i * 0.05],
          steps: [2, 1],
          lift: 0.004
        })
      )
    ),
    tailLamp: [createPatch(TAIL_LAMP, { steps: [10, 5] })],
    black: [
      createPipe(
        [
          [0, 0.885, 0.9],
          [0, 0.83, 0.955],
          [0, 0.74, 0.99]
        ],
        0.02
      ),
      createRearMudguard({ radius: 0.345, halfWidth: 0.068, from: 1.0, to: 2.0 }),
      ...SIDES.map((side) =>
        createPipe(
          [
            [side * 0.1, 0.83, 0.56],
            [side * 0.142, 0.86, 0.6],
            [side * 0.135, 0.89, 0.76],
            [side * 0.085, 0.89, 0.84]
          ],
          0.0105,
          { sides: 8 }
        )
      )
    ]
  };
}

export function createCollegeBody() {
  return {
    ...createRunningGear({
      frontMudguard: { halfWidth: 0.062, from: 1.05, to: 2.35, steps: 12 }
    }),
    bodywork: [
      {
        gloss: [createPatch(TANK, { steps: [26, 18] })],
        dark: SIDES.map((side) =>
          createPatch(SHROUD, {
            across: [side * 0.56, side * 0.8],
            along: [0.24, 0.6],
            steps: [3, 7],
            lift: 0.004
          })
        ),
        body: [
          ...SIDES.map((side) =>
            createPatch(SHROUD, { across: [side * 0.3, side], steps: [9, 12] })
          ),
          createPatch(BELLY, { steps: [16, 10] })
        ]
      },
      createFillerCap(TANK, 18),
      createCushion(RIDER_CUSHION),
      createCushion(PILLION, { rows: 9 }),
      createTail(),
      ...createEngine(),
      createExhaust(SILENCER),
      createFrame(),
      createShocks(),
      createRearEnd(null)
    ],
    steering: [
      ...createFork('none'),
      createSharpCowl(),
      createPlateHolder(FRONT_PLATE),
      ...createBarAndMirrors(),
      createFrontIndicators(2)
    ],
    details: {
      body: [
        ...SIDES.flatMap((side) => [
          { geometry: createStripe(TANK, [side * 0.07, side * 0.24]), ...WHITE },
          { geometry: createStripe(TANK, [side * 0.29, side * 0.33]), ...WHITE }
        ])
      ],
      steering: createScreen()
    },
    labels: {
      body: [
        ...createTankFlashes(TANK, { across: [0.8, 0.48], along: [0.36, 0.72] }),
        createRearPlate()
      ],
      steering: [createCowlFlash(COWL, [0.56, 0.72]), createFrontPlate(FRONT_PLATE)]
    },
    headlamp: LAMP,
    tailLamp: { y: 0.893, z: 1.03 }
  };
}
