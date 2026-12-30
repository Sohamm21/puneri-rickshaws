import { box, loft } from '../../geometry.js';
import { createGrabRail } from '../bodywork.js';
import { turnOnPipe } from '../engine.js';
import { createRearEnd, createShocks } from '../frame.js';
import {
  createCowlFlash,
  createFrontPlate,
  createRearPlate,
  createTankFlashes
} from '../labels.js';
import { FRONT_AXLE, PASSENGER_PEG, REAR_AXLE, WHEEL_RADIUS } from '../measures.js';
import {
  createBlock,
  createDrum,
  createHull,
  createMudguard,
  createNose,
  createPatch,
  createPipe,
  SIDES
} from '../shapes.js';
import { createBarAndMirrors } from '../steering.js';
import { createFrontWheel, createRearWheel, onFork } from '../wheels.js';
import { createCushion, createLine, range } from './parts.js';

// A gearless electric scooter: a flat floor between a shield for the legs and a body that closes in the rear wheel.
// It needs no silencer, but its owner wants to be heard and has fitted a slim one.

// The shield in front of the legs. It does not turn, so it goes round the front wheel.
const SHIELD = createNose(
  [
    [0.29, 0.165, -0.345, -0.36],
    [0.42, 0.205, -0.355, -0.4],
    [0.55, 0.228, -0.37, -0.43],
    [0.67, 0.23, -0.385, -0.545],
    [0.8, 0.22, -0.4, -0.61],
    [0.89, 0.18, -0.415, -0.6],
    [0.945, 0.12, -0.425, -0.545]
  ],
  0.7
);
// What turns with the handlebar, with the headlamp in it.
const COWL = createNose(
  [
    [0.945, 0.06, -0.43, -0.505],
    [0.965, 0.125, -0.415, -0.57],
    [1.01, 0.158, -0.4, -0.605],
    [1.065, 0.16, -0.39, -0.59],
    [1.11, 0.14, -0.4, -0.55],
    [1.155, 0.11, -0.43, -0.515],
    [1.175, 0.06, -0.455, -0.495]
  ],
  0.72
);
const FLOOR = createHull(
  [
    [-0.365, 0.14, 0.25, 0.3],
    [-0.31, 0.222, 0.225, 0.312],
    [-0.1, 0.236, 0.215, 0.312],
    [0.09, 0.23, 0.22, 0.312],
    [0.17, 0.17, 0.25, 0.31]
  ],
  0.3
);
const REAR = createHull(
  [
    [0.055, 0.02, 0.4, 0.6],
    [0.075, 0.13, 0.27, 0.73],
    [0.18, 0.162, 0.255, 0.782],
    [0.36, 0.172, 0.33, 0.792],
    [0.55, 0.168, 0.44, 0.806],
    [0.75, 0.142, 0.535, 0.838],
    [0.92, 0.104, 0.64, 0.866],
    [0.985, 0.06, 0.72, 0.862]
  ],
  0.5
);
const TAIL_LAMP = createHull(
  [
    [0.945, 0.098, 0.782, 0.868],
    [0.99, 0.086, 0.79, 0.86],
    [1.0, 0.03, 0.81, 0.84]
  ],
  0.4
);
const SEAT = [
  [0.0, 0.07, 0.775, 0.828],
  [0.08, 0.125, 0.768, 0.838],
  [0.26, 0.156, 0.772, 0.838],
  [0.4, 0.156, 0.785, 0.852],
  [0.49, 0.148, 0.8, 0.888],
  [0.68, 0.136, 0.822, 0.898],
  [0.86, 0.1, 0.845, 0.905],
  [0.92, 0.05, 0.86, 0.895]
];
const FINISH = { white: [0.22, 0], light: [0.2, 0, 3.4] };

// The shield with the panel that the rider has before his knees, with an open pocket and a hook for bags.
function createShield() {
  const inside = createNose(
    [
      [0.29, 0.162, -0.343, -0.34],
      [0.5, 0.218, -0.363, -0.335],
      [0.7, 0.226, -0.387, -0.35],
      [0.86, 0.194, -0.41, -0.362],
      [0.945, 0.118, -0.424, -0.372]
    ],
    0.45
  );
  return {
    gloss: [createPatch(SHIELD, { steps: [20, 14] })],
    // The lower edge and the two flanks stand out in the second colour.
    body: SIDES.map((side) =>
      createPatch(SHIELD, {
        across: [side * 0.7, side],
        along: [0.04, 0.9],
        steps: [4, 10],
        lift: 0.004
      })
    ),
    black: [
      createPatch(inside, { steps: [14, 10] }),
      createPatch(SHIELD, {
        across: [-0.34, 0.34],
        along: [0.02, 0.36],
        steps: [8, 6],
        lift: 0.004
      }),
      createPipe(
        [
          [-0.05, 0.75, -0.352],
          [0, 0.72, -0.3],
          [0.0, 0.755, -0.285]
        ],
        0.006
      )
    ],
    dark: [createBlock(0.24, 0.11, 0.012, 0, 0.62, -0.342)],
    indicator: SIDES.map((side) =>
      createPatch(SHIELD, {
        across: [side * 0.42, side * 0.68],
        along: [0.66, 0.74],
        steps: [4, 2],
        lift: 0.006
      })
    )
  };
}

// Floor with a ribbed rubber mat, the box of the battery below it and a stand.
function createFloor() {
  return {
    gloss: [createPatch(FLOOR, { steps: [14, 10] })],
    body: SIDES.map((side) =>
      createPatch(FLOOR, {
        across: [side * 0.8, side * 0.97],
        along: [0.14, 0.88],
        steps: [2, 8],
        lift: 0.003
      })
    ),
    rubber: [
      createBlock(0.4, 0.005, 0.38, 0, 0.3125, -0.1),
      ...range(7).map((i) => box(0.36, 0.003, 0.018, 0, 0.3155, -0.25 + i * 0.05))
    ],
    black: [
      createBlock(0.34, 0.075, 0.42, 0, 0.215, -0.09),
      ...SIDES.map((side) =>
        createPipe(
          [
            [side * 0.1, 0.2, 0.12],
            [side * 0.125, 0.165, 0.26],
            [side * 0.13, 0.17, 0.34]
          ],
          0.011
        )
      )
    ]
  };
}

// Closed body under the seat, with vents, a lower half in the second colour and pegs that fold out.
function createRearBody() {
  const vents = SIDES.flatMap((side) =>
    range(4).map((i) =>
      createPatch(REAR, {
        across: [side * 0.86, side * 0.97],
        along: [0.58 + i * 0.035, 0.597 + i * 0.035],
        steps: [2, 1],
        lift: 0.009
      })
    )
  );
  const { x, top, z } = PASSENGER_PEG;
  return {
    gloss: [createPatch(REAR, { steps: [20, 18] })],
    body: SIDES.map((side) =>
      createPatch(REAR, {
        across: [side * 0.8, side],
        along: [0.13, 0.9],
        steps: [4, 14],
        lift: 0.005
      })
    ),
    dark: vents,
    tailLamp: [createPatch(TAIL_LAMP, { steps: [12, 5] })],
    rubber: SIDES.map((side) =>
      createDrum(
        0.0135,
        ...[side * (x - 0.05), side * (x + 0.05)].sort((a, b) => a - b),
        10
      ).translate(0, top - 0.0135, z)
    ),
    metalDark: SIDES.map((side) =>
      createPipe(
        [
          [side * 0.1, 0.35, 0.24],
          [side * 0.19, top - 0.0135, z]
        ],
        0.011
      )
    )
  };
}

// Cowl round the handlebar with a wide headlamp and a light above it.
function createHandlebarCowl() {
  const lampAt = (across, along, lift) =>
    createPatch(COWL, { across, along, steps: [12, 4], lift });
  const back = createNose(
    [
      [0.96, 0.12, -0.418, -0.385],
      [1.02, 0.155, -0.4, -0.372],
      [1.045, 0.158, -0.394, -0.374],
      [1.065, 0.14, -0.4, -0.392]
    ],
    0.4
  );
  return {
    gloss: [
      createPatch(COWL, { along: [0, 0.76], steps: [22, 11] }),
      createPatch(back, { steps: [14, 5] }),
      ...SIDES.map((side) =>
        createPipe(
          [
            [side * 0.1, 1.035, -0.4, 0.036],
            [side * 0.17, 1.045, -0.384, 0.03],
            [side * 0.21, 1.045, -0.368, 0.021]
          ],
          0.03,
          { sides: 12 }
        )
      )
    ],
    dark: [
      createPatch(COWL, { along: [0.76, 1], steps: [18, 4], lift: 0.003 }),
      lampAt([-0.56, 0.56], [0.24, 0.52], 0.004)
    ],
    chrome: [lampAt([-0.5, 0.5], [0.275, 0.49], 0.006)],
    lamp: SIDES.map((side) => lampAt([side * 0.05, side * 0.46], [0.3, 0.465], 0.009))
  };
}

// The front wheel hangs on two short legs under one stem, with a deep mudguard.
function createShortFork() {
  const { y, z } = FRONT_AXLE;
  return {
    black: [
      ...SIDES.map((side) =>
        createPipe([onFork(side * 0.076, -0.02), onFork(side * 0.076, 0.35)], 0.02, {
          sides: 10
        })
      ),
      createPipe([onFork(0, 0.35), onFork(0, 0.62)], 0.026, { sides: 10 }),
      box(0.18, 0.03, 0.05, ...onFork(0, 0.352))
    ],
    steel: [createDrum(0.009, -0.085, 0.085, 8).translate(0, y, z)],
    gloss: [
      createMudguard({
        radius: WHEEL_RADIUS + 0.024,
        halfWidth: 0.074,
        from: 0.62,
        to: 2.32,
        steps: 16,
        depth: 0.09
      }).translate(0, y, z)
    ]
  };
}

// One thick arm beside the wheel, whose motor is in its hub.
function createArm() {
  const { y, z } = REAR_AXLE;
  return {
    black: [
      createBlock(0.05, 0.1, 0.5, -0.115, 0.325, 0.42),
      createDrum(0.075, -0.142, -0.088, 18, 0.008).translate(0, y, z),
      createPipe(
        [
          [0.09, 0.35, 0.16],
          [0.1, 0.32, 0.4],
          [0.1, y, z]
        ],
        0.017
      )
    ],
    steel: [createDrum(0.011, -0.15, 0.125, 8).translate(0, y, z)]
  };
}

const MOTOR = {
  silencer: [createDrum(0.118, -0.05, 0.05, 28, 0.012)],
  metalDark: [createDrum(0.06, 0.05, 0.062, 18)]
};

// A short, slim silencer below the seat, closed in front, with a bright ring round its dark mouth.
function createSoundPipe() {
  const can = { colour: 0x2b2f31, finish: [0.42, 0.55] };
  const ring = { colour: 0xb9bec0, finish: [0.28, 0.9] };
  const mouth = { colour: 0x0b0c0d, finish: [0.95, 0] };
  return [
    {
      geometry: turnOnPipe(
        [
          [0.001, 0.1],
          [0.026, 0.104],
          [0.04, 0.125],
          [0.045, 0.16],
          [0.046, 0.43],
          [0.043, 0.452]
        ],
        24
      ),
      ...can
    },
    {
      geometry: turnOnPipe(
        [
          [0.044, 0.448],
          [0.0445, 0.468],
          [0.041, 0.476],
          [0.034, 0.477],
          [0.031, 0.47],
          [0.031, 0.44]
        ],
        24
      ),
      ...ring
    },
    {
      geometry: turnOnPipe(
        [
          [0.0315, 0.447],
          [0.001, 0.446]
        ],
        24
      ),
      ...mouth
    },
    // The bracket that holds it to the frame.
    {
      geometry: createPipe(
        [
          [0.165, 0.37, 0.6],
          [0.15, 0.44, 0.57],
          [0.12, 0.5, 0.54]
        ],
        0.009,
        { sides: 8 }
      ),
      ...can
    }
  ];
}

const BOLT = [
  [0.024, 0.06],
  [-0.036, -0.0096],
  [-0.0048, -0.0096],
  [-0.024, -0.06],
  [0.036, 0.012],
  [0.0048, 0.012]
];

// The shock absorbers, closer together because they are inside the body.
function createInnerShocks() {
  const shocks = createShocks();
  for (const part of Object.values(shocks).flat()) part.scale(0.78, 1, 1);
  return shocks;
}

// A white bolt on both sides below the seat, bent like the body.
function createBolts() {
  return SIDES.map((side) => {
    const [high, middle, low, right, across, inner] = BOLT.map(([z, y]) => {
      const [x] = REAR(side * 0.93, 0.33);
      return [side * (Math.abs(x) + 0.0075), 0.5 + y, 0.265 + z];
    });
    return {
      geometry: loft([
        [high, inner, across],
        [middle, low, right]
      ]),
      colour: 0xf1f4f1,
      finish: FINISH.white
    };
  });
}

export function createElectricBody() {
  const cushion = createCushion(SEAT, { seams: [0.55], rows: 16 });
  return {
    bodywork: [
      createShield(),
      createFloor(),
      createRearBody(),
      cushion,
      createGrabRail(),
      createInnerShocks(),
      createRearEnd()
    ],
    steering: [createHandlebarCowl(), ...createBarAndMirrors()],
    lowerFork: [createShortFork()],
    swingarm: [createArm()],
    frontWheel: createFrontWheel('blades'),
    rearWheel: [...createRearWheel('blades'), MOTOR],
    details: {
      body: [
        ...createSoundPipe(),
        ...createBolts(),
        ...SIDES.map((side) => ({
          geometry: createLine(SHIELD, side * 0.69, [0.5, 0.93], 0.0055),
          colour: 0xeef3f3,
          finish: FINISH.light
        }))
      ],
      steering: []
    },
    labels: {
      body: [
        ...createTankFlashes(REAR, {
          across: [0.74, 0.47],
          along: [0.54, 0.83],
          lift: 0.007
        }),
        createCowlFlash(SHIELD, [0.72, 0.89]),
        createRearPlate(),
        createFrontPlate({ y: 0.715, z: -0.592, tilt: 0.44 })
      ],
      steering: []
    },
    headlamp: { y: 1.035, z: -0.615 },
    tailLamp: { y: 0.825, z: 1.0 }
  };
}
