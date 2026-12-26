import * as THREE from 'three';
import { arch, box, loft, mergeColoured } from '../../geometry.js';
import { pole } from './pole.js';

const SIDES = [-1, 1];
const AXLES = [-0.62, 0.56];
const COLOURS = {
  seat: 0x1b1a1a,
  tyre: 0x19191a,
  rim: 0x85898c,
  metal: 0x74787b,
  lamp: 0xdadddd,
  tailLamp: 0x8f1410
};

function disc(radius, width, z, height, sides) {
  return new THREE.CylinderGeometry(radius, radius, width, sides)
    .rotateZ(Math.PI / 2)
    .translate(0, height, z);
}

// Rounded shape through arch-shaped slices of [z, halfWidth, bottom, top].
function createShell(slices, segments = 6) {
  const profile = arch(0.6, segments);
  return loft(
    slices.map(([z, halfWidth, bottom, top]) =>
      profile.map(([across, up]) => [across * halfWidth, bottom + up * (top - bottom), z])
    )
  );
}

// The curved leg shield, as slices of [y, halfWidth, sideZ, middleZ] from bottom to top.
function createShield(segments = 6) {
  const profile = arch(0.8, segments);
  return loft(
    [
      [0.3, 0.13, -0.3, -0.36],
      [0.5, 0.2, -0.34, -0.45],
      [0.78, 0.21, -0.38, -0.52],
      [0.96, 0.13, -0.42, -0.53]
    ].map(([y, halfWidth, sideZ, middleZ]) =>
      profile.map(([across, out]) => [
        across * halfWidth,
        y,
        sideZ + (middleZ - sideZ) * out
      ])
    )
  );
}

const TAIL = [
  [-0.02, 0.1, 0.34, 0.5],
  [0.08, 0.16, 0.32, 0.72],
  [0.45, 0.19, 0.36, 0.78],
  [0.75, 0.15, 0.5, 0.79],
  [0.9, 0.06, 0.66, 0.74]
];

function createBody() {
  return [
    createShell(TAIL),
    createShield(),
    // Handlebar cover and front mudguard.
    createShell([
      [-0.55, 0.06, 0.98, 1.06],
      [-0.46, 0.13, 0.95, 1.12],
      [-0.36, 0.1, 0.96, 1.08]
    ]),
    createShell(
      [
        [-0.88, 0.05, 0.34, 0.37],
        [-0.72, 0.07, 0.4, 0.49],
        [-0.52, 0.07, 0.4, 0.5],
        [-0.42, 0.06, 0.34, 0.42]
      ],
      4
    )
  ];
}

export function createScooter(colour) {
  const shiny = mergeColoured(
    { ...COLOURS, body: colour },
    [
      {
        body: createBody(),
        lamp: [box(0.15, 0.09, 0.04, 0, 1.03, -0.55)],
        tailLamp: [box(0.15, 0.06, 0.04, 0, 0.7, 0.89)]
      }
    ],
    0.32
  );
  const dull = mergeColoured(
    COLOURS,
    [
      {
        seat: [
          createShell([
            [0, 0.1, 0.72, 0.8],
            [0.2, 0.15, 0.74, 0.86],
            [0.55, 0.14, 0.76, 0.89],
            [0.84, 0.08, 0.78, 0.87]
          ]),
          box(0.27, 0.05, 0.42, 0, 0.31, -0.14),
          ...SIDES.map((side) =>
            pole([side * 0.22, 1.05, -0.4], [side * 0.35, 1.06, -0.36], 0.02)
          )
        ],
        tyre: AXLES.map((z) => disc(0.225, 0.085, z, 0.225, 12)),
        rim: AXLES.map((z) => disc(0.13, 0.095, z, 0.225, 8)),
        metal: [
          pole([-0.24, 1.05, -0.42], [0.24, 1.05, -0.42], 0.014),
          pole([0.13, 0.22, 0.3], [0.15, 0.3, 0.84], 0.035),
          ...SIDES.map((side) =>
            pole([side * 0.2, 1.05, -0.43], [side * 0.27, 1.24, -0.42], 0.008)
          ),
          ...SIDES.map((side) => box(0.1, 0.06, 0.015, side * 0.28, 1.26, -0.42))
        ]
      }
    ],
    0.75
  );
  const scooter = new THREE.Group();
  scooter.add(...shiny.children, ...dull.children);
  return scooter;
}

// The same outline with a quarter of the triangles, for scooters far down the street.
export function createDistantScooter(colour) {
  return mergeColoured(
    { ...COLOURS, body: colour },
    [
      {
        body: [createShell(TAIL, 4), createShield(4)],
        seat: [
          box(0.26, 0.1, 0.78, 0, 0.83, 0.42),
          box(0.27, 0.05, 0.42, 0, 0.31, -0.14),
          pole([-0.33, 1.05, -0.4], [0.33, 1.05, -0.4], 0.04)
        ],
        tyre: AXLES.map((z) => disc(0.225, 0.085, z, 0.225, 6))
      }
    ],
    0.5
  );
}
