import * as THREE from 'three';
import { box } from '../geometry.js';
import { SILENCER_END } from './measures.js';
import { createBlock, createDrum, createPipe, SIDES } from './shapes.js';

// Leaning a little forward, like the cylinder it stands for.
const CYLINDER = { y: 0.4, z: -0.13 };
const CLASSIC = { lean: 0.28, fins: 8, girth: 1 };

// Moves a part that was made standing on y = 0 onto the crankcase.
const onCrankcase = (geometry, { lean, girth }) =>
  geometry.scale(girth, 1, girth).rotateX(-lean).translate(0, CYLINDER.y, CYLINDER.z);

// Cooling fins round the cylinder, with its head and the cover of the valves on top.
function createCylinder({ fins }) {
  const gap = 0.196 / fins;
  return {
    metalDark: [
      box(0.105, 0.2, 0.115, 0, 0.12, 0),
      createBlock(0.13, 0.05, 0.15, 0, 0.27, 0)
    ],
    engine: [
      ...Array.from({ length: fins }, (_, i) => {
        const size = i > fins / 2 ? 0.02 : 0;
        return box(0.165 + size, 0.007, 0.17 + size, 0, 0.045 + i * gap, 0);
      }),
      box(0.12, 0.02, 0.14, 0, 0.245, 0)
    ],
    steel: SIDES.map((side) =>
      createDrum(0.03, 0, 0.012, 10).translate(side * 0.066 - 0.006, 0.268, 0)
    )
  };
}

// Round covers on both sides of the crankcase with a ring of bolts.
function createCover(side, { y, z, radius, out }) {
  const place = (geometry) => geometry.translate(0, y, z);
  const drum = (size, from, to, segments) =>
    place(
      createDrum(size, ...[side * from, side * to].sort((a, b) => a - b), segments, 0.007)
    );
  const bolts = Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * Math.PI * 2 + 0.3;
    return drum(0.006, out - 0.01, out + 0.005, 6).translate(
      0,
      Math.sin(angle) * radius * 0.86,
      Math.cos(angle) * radius * 0.86
    );
  });
  return {
    engine: [drum(radius, 0.05, out, 22)],
    metalDark: [drum(radius * 0.62, out, out + 0.007, 18)],
    steel: bolts
  };
}

// Crankcase, cylinder, carburettor and the pedal for the gears. The cylinder leans forward by `lean` radians and is `girth` times as
// thick as the classic one.
export function createEngine(shape = {}) {
  const own = { ...CLASSIC, ...shape };
  const cylinder = createCylinder(own);
  for (const part of Object.values(cylinder).flat()) onCrankcase(part, own);
  return [
    cylinder,
    createCover(1, { y: 0.325, z: -0.06, radius: 0.098, out: 0.125 }),
    createCover(1, { y: 0.35, z: 0.075, radius: 0.066, out: 0.108 }),
    createCover(-1, { y: 0.325, z: -0.06, radius: 0.092, out: 0.12 }),
    createCover(-1, { y: 0.345, z: 0.08, radius: 0.062, out: 0.105 }),
    {
      engine: [
        createBlock(0.17, 0.17, 0.34, 0, 0.325, -0.01),
        createBlock(0.13, 0.12, 0.17, 0, 0.42, 0.06)
      ],
      metalDark: [
        createBlock(0.15, 0.05, 0.28, 0, 0.225, -0.02),
        createPipe(
          [
            [0, 0.6, -0.11],
            [0, 0.6, 0.0],
            [0, 0.62, 0.1]
          ],
          0.026
        )
      ],
      steel: [
        // Pedal for the gears on the left and for the brake on the right.
        createPipe(
          [
            [-0.13, 0.33, 0.06],
            [-0.15, 0.305, 0.0],
            [-0.155, 0.31, -0.09]
          ],
          0.0065,
          { sides: 6 }
        ),
        createDrum(0.011, -0.205, -0.15, 8).translate(0, 0.312, -0.09),
        createPipe(
          [
            [0.13, 0.27, 0.08],
            [0.16, 0.27, 0.0],
            [0.165, 0.3, -0.09]
          ],
          0.0065,
          { sides: 6 }
        ),
        box(0.05, 0.008, 0.03, 0.18, 0.303, -0.095)
      ]
    }
  ];
}

// Something round about the line of the silencer, from an `outline` of [radius, metres along].
export function turnOnPipe(outline, segments) {
  return new THREE.LatheGeometry(
    outline.map(([radius, along]) => new THREE.Vector2(radius, along)),
    segments
  )
    .rotateX(Math.PI / 2 - SILENCER_END.rise)
    .translate(0.17, 0.29, 0.4);
}

// The rear end of the silencer and a little more, for the glow of hot metal.
export function createSilencerSleeve() {
  return turnOnPipe(
    [
      [0.0485, 0.3],
      [0.0485, 0.45],
      [0.0445, 0.477],
      [0.027, 0.482],
      [0.0225, 0.45]
    ],
    16
  );
}

const SILENCER = [
  [0.016, 0],
  [0.034, 0.05],
  [0.045, 0.085],
  [0.047, 0.1],
  [0.047, 0.45],
  [0.043, 0.475],
  [0.026, 0.48],
  [0.024, 0.45],
  [0, 0.45]
];

// Pipe that bends down from the front of the cylinder and runs back under the engine to the
// silencer on the right, whose `outline` is that of turnOnPipe. All of them end at SILENCER_END.
export function createExhaust(silencer = SILENCER) {
  return {
    silencer: [
      createPipe(
        [
          [0.02, 0.575, -0.25],
          [0.045, 0.565, -0.32],
          [0.07, 0.46, -0.345],
          [0.085, 0.31, -0.3],
          [0.1, 0.22, -0.18],
          [0.125, 0.205, 0.0],
          [0.155, 0.225, 0.22],
          [0.17, 0.29, 0.405]
        ],
        0.0175,
        { sides: 10, steps: 3 }
      ),
      turnOnPipe(silencer, 16)
    ],
    // Shield that keeps the leg of the passenger off the hot silencer.
    metalDark: [
      turnOnPipe(
        [
          [0.0475, 0.12],
          [0.051, 0.125],
          [0.051, 0.29],
          [0.0475, 0.295]
        ],
        16
      )
    ]
  };
}

// Bent tubes in front of the engine that save it, and the legs, when the bike falls over.
export function createCrashGuard() {
  const loop = (side) => [
    [side * 0.03, 0.66, -0.33],
    [side * 0.13, 0.665, -0.345],
    [side * 0.235, 0.62, -0.325],
    [side * 0.26, 0.5, -0.285],
    [side * 0.235, 0.375, -0.25],
    [side * 0.13, 0.305, -0.235],
    [side * 0.03, 0.3, -0.235]
  ];
  return {
    steel: SIDES.map((side) => createPipe(loop(side), 0.0125, { sides: 8, steps: 3 }))
  };
}
