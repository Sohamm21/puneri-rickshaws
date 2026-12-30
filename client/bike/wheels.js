import * as THREE from 'three';
import { box } from '../geometry.js';
import {
  FRONT_AXLE,
  REAR_AXLE,
  STEERING,
  SWINGARM_PIVOT,
  WHEEL_RADIUS
} from './measures.js';
import { createDrum, createMudguard, createPipe, SIDES, spin } from './shapes.js';

const SPOKES = 6;
const WIRES = 28;
const FRONT = { halfWidth: 0.043, segments: 32 };
const REAR = { halfWidth: 0.055, segments: 32 };
const FORK_X = 0.088;
const DISC_X = 0.062;

// Pair of thin tapered spokes that leave the hub together and meet the rim apart.
function createSpokePair(turn) {
  return SIDES.map((side) => {
    const spoke = box(0.02, 0.172, 0.017, 0, 0.128, 0);
    const { position } = spoke.attributes;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 0.1) position.setX(i, position.getX(i) * 1.9);
      else position.setZ(i, position.getZ(i) * 0.8);
    }
    return spoke
      .rotateX(side * 0.13)
      .translate(0, 0, side * 0.008)
      .rotateX(turn);
  });
}

// Thin wires that cross each other between the hub and the rim, on both sides.
function createWires() {
  return Array.from({ length: WIRES }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const lean = i % 4 < 2 ? 0.55 : -0.55;
    const from = new THREE.Vector3(side * 0.034, 0.045, 0);
    const to = new THREE.Vector3(side * 0.006, 0.216, 0);
    from.applyAxisAngle(new THREE.Vector3(1, 0, 0), lean);
    const [start, end] = [from, to].map((point) =>
      point
        .applyAxisAngle(new THREE.Vector3(1, 0, 0), (i / WIRES) * Math.PI * 2)
        .toArray()
    );
    return createPipe([start, end], 0.0021, { sides: 3 });
  });
}

// What is between the rim and the hub, for each kind of wheel.
const MIDDLES = {
  cast: () =>
    Array.from({ length: SPOKES }, (_, i) =>
      createSpokePair((i / SPOKES) * Math.PI * 2)
    ).flat(),
  wire: createWires,
  // Five broad blades, as scooters have.
  blades: () =>
    Array.from({ length: 5 }, (_, i) =>
      box(0.034, 0.18, 0.052, 0, 0.125, 0)
        .applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0.35, 0, 0))
        .rotateX((i / 5) * Math.PI * 2)
    )
};

// Tyre on an alloy rim with a painted line, around x = 0, y = 0, z = 0. `middle` is one of MIDDLES.
function createWheel({ halfWidth, segments, middle }) {
  const both = (half) => [
    ...half.map(([radius, x]) => [radius, -x]),
    ...half.map(([radius, x]) => [radius, x]).reverse()
  ];
  const line = (side) =>
    spin(
      [
        [0.231, side * (halfWidth * 0.8 + 0.0015)],
        [0.239, side * (halfWidth * 0.8 + 0.0015)]
      ],
      segments
    );
  return {
    tyre: [
      spin(
        both([
          [0.242, halfWidth * 0.78],
          [0.262, halfWidth],
          [0.28, halfWidth * 0.93],
          [0.293, halfWidth * 0.6],
          [WHEEL_RADIUS, 0.008]
        ]),
        segments
      )
    ],
    rim: [
      spin(
        [
          [0.244, halfWidth * 0.8],
          [0.226, halfWidth * 0.8],
          [0.212, halfWidth * 0.4],
          [0.212, -halfWidth * 0.4],
          [0.226, -halfWidth * 0.8],
          [0.244, -halfWidth * 0.8]
        ],
        segments
      ),
      ...MIDDLES[middle](),
      createDrum(0.05, -0.045, 0.045, 16)
    ],
    body: SIDES.map(line)
  };
}

// Front wheel, whose `middle` is one of MIDDLES. Its brake is a disc with a ring of holes on the right, or an old drum.
export function createFrontWheel(middle = 'cast', hasDrum = false) {
  if (hasDrum)
    return [
      createWheel({ ...FRONT, middle }),
      {
        metalDark: [createDrum(0.082, 0.02, 0.066, 20)],
        steel: [createDrum(0.05, 0.066, 0.07, 14)]
      }
    ];
  const holes = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    const radius = i % 2 ? 0.108 : 0.096;
    return createDrum(0.0055, DISC_X - 0.0035, DISC_X + 0.0035, 6).translate(
      0,
      Math.sin(angle) * radius,
      Math.cos(angle) * radius
    );
  });
  return [
    createWheel({ ...FRONT, middle }),
    {
      steel: [
        spin(
          [
            [0.082, DISC_X - 0.002],
            [0.122, DISC_X - 0.002],
            [0.122, DISC_X + 0.002],
            [0.082, DISC_X + 0.002]
          ],
          28
        )
      ],
      dark: holes,
      metalDark: [
        createDrum(0.045, 0.04, DISC_X + 0.003, 12),
        ...Array.from({ length: 5 }, (_, i) =>
          box(0.004, 0.05, 0.02, DISC_X, 0.064, 0).rotateX((i / 5) * Math.PI * 2)
        )
      ]
    }
  ];
}

// Rear wheel with the drum of its brake and the sprocket of the chain.
export function createRearWheel(middle = 'cast') {
  return [
    createWheel({ ...REAR, middle }),
    {
      metalDark: [createDrum(0.078, 0.02, 0.068, 20), createDrum(0.07, -0.07, -0.055, 18)]
    }
  ];
}

// A point of the fork `up` metres above the axle, `x` from the middle.
export function onFork(x, up) {
  const { rake } = STEERING;
  return [x, FRONT_AXLE.y + up * Math.cos(rake), FRONT_AXLE.z + up * Math.sin(rake)];
}

const FRONT_MUDGUARD = {
  radius: WHEEL_RADIUS + 0.018,
  halfWidth: 0.067,
  from: 0.8,
  to: 2.75,
  steps: 16
};

// What springs up and down with the front wheel: the lower fork legs, mudguard and brake caliper,
// which a wheel with a drum does not have.
export function createLowerFork(mudguard = {}, hasDrum = false) {
  return {
    metal: SIDES.flatMap((side) => [
      createPipe([onFork(side * FORK_X, -0.02), onFork(side * FORK_X, 0.33)], 0.0235, {
        sides: 12
      }),
      createDrum(0.02, side * FORK_X - 0.018, side * FORK_X + 0.018, 10).translate(
        0,
        FRONT_AXLE.y,
        FRONT_AXLE.z
      )
    ]),
    steel: [
      createDrum(0.009, -FORK_X, FORK_X, 8).translate(0, FRONT_AXLE.y, FRONT_AXLE.z)
    ],
    gloss: [
      createMudguard({ ...FRONT_MUDGUARD, ...mudguard }).translate(
        0,
        FRONT_AXLE.y,
        FRONT_AXLE.z
      )
    ],
    black: [
      ...SIDES.map((side) =>
        box(0.03, 0.035, 0.09, side * 0.072, FRONT_AXLE.y + 0.29, FRONT_AXLE.z + 0.1)
      ),
      ...(hasDrum
        ? []
        : [
            box(
              0.034,
              0.075,
              0.05,
              DISC_X + 0.002,
              FRONT_AXLE.y + 0.05,
              FRONT_AXLE.z + 0.105
            )
          ])
    ],
    body: hasDrum
      ? []
      : [
          box(
            0.002,
            0.02,
            0.035,
            DISC_X + 0.02,
            FRONT_AXLE.y + 0.05,
            FRONT_AXLE.z + 0.105
          )
        ]
  };
}

// Upper fork tubes and the lower one of the two plates that hold them. Their `cover` is 'boots' of rubber, 'tubes' of
// painted metal or 'none'.
export function createUpperFork(cover = 'boots') {
  const rings = [0.33, 0.352, 0.374, 0.396, 0.418, 0.44, 0.462];
  const boot = rings.flatMap((up) => [
    [up, 0.03],
    [up + 0.011, 0.025]
  ]);
  return {
    chrome: SIDES.map((side) =>
      createPipe([onFork(side * FORK_X, 0.3), onFork(side * FORK_X, 0.77)], 0.0175, {
        sides: 12
      })
    ),
    gloss:
      cover === 'tubes'
        ? SIDES.map((side) =>
            createPipe(
              [onFork(side * FORK_X, 0.34), onFork(side * FORK_X, 0.74)],
              0.029,
              {
                sides: 12
              }
            )
          )
        : [],
    rubber: (cover === 'boots' ? SIDES : []).map((side) =>
      new THREE.LatheGeometry(
        boot.map(([up, radius]) => new THREE.Vector2(radius, up)),
        12
      )
        .rotateX(STEERING.rake)
        .translate(side * FORK_X, FRONT_AXLE.y, FRONT_AXLE.z)
    ),
    black: [
      box(0.23, 0.035, 0.07, 0, 0, 0)
        .rotateX(STEERING.rake)
        .translate(...onFork(0, 0.55).map((value, axis) => value + [0, 0, 0.02][axis])),
      ...SIDES.map((side) =>
        createPipe([onFork(side * FORK_X, 0.5), onFork(side * FORK_X, 0.6)], 0.027, {
          sides: 12
        })
      )
    ]
  };
}

// Arms that hold the rear wheel, with the cover of the chain on the left.
export function createSwingarm() {
  const { y, z } = SWINGARM_PIVOT;
  const axle = REAR_AXLE;
  const arm = (side) =>
    createPipe(
      [
        [side * 0.075, y, z],
        [side * 0.098, y - 0.02, z + 0.2],
        [side * 0.098, axle.y, axle.z + 0.05]
      ],
      0.019
    );
  const chainCover = [
    [z - 0.02, 0.075, 0.33, 0.395],
    [z + 0.12, 0.075, 0.315, 0.405],
    [axle.z - 0.12, 0.075, 0.27, 0.375],
    [axle.z, 0.075, 0.225, 0.375],
    [axle.z + 0.075, 0.075, 0.265, 0.335]
  ];
  return {
    black: [
      ...SIDES.map(arm),
      ...chainCover.slice(1).map(([toZ, , bottom, top], i) => {
        const [fromZ, , fromBottom, fromTop] = chainCover[i];
        const plate = box(0.022, 1, 1, -0.122, 0, 0);
        const { position } = plate.attributes;
        for (let corner = 0; corner < position.count; corner++) {
          const isBack = position.getZ(corner) > 0;
          const isTop = position.getY(corner) > 0;
          position.setY(
            corner,
            isBack ? (isTop ? top : bottom) : isTop ? fromTop : fromBottom
          );
          position.setZ(corner, isBack ? toZ : fromZ);
        }
        plate.computeVertexNormals();
        return plate;
      })
    ],
    steel: [
      createDrum(0.011, -0.135, 0.125, 8).translate(0, axle.y, axle.z),
      createDrum(0.017, 0.1, 0.13, 6).translate(0, axle.y, axle.z)
    ]
  };
}
