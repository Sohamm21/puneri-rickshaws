import * as THREE from 'three';
import { box, loft, mergeColoured, sideProfile } from '../../geometry.js';
import { createContactShadow } from '../contactShadow.js';
import { reflectSky } from '../street/glass.js';
import { pole } from '../street/pole.js';
import { createTextBoard } from './textBoard.js';
import { createHeavyWheel } from './heavyWheel.js';

const SIDES = [-1, 1];
const FRONT = -4.9;
const REAR = 4.9;
const HALF_WIDTH = 1.2;
const WHEEL_RADIUS = 0.48;
const AXLES = [-2.9, 2.5];
// Height where the lower colour meets the upper one.
const PAINT_LINE = 1.11;
const WINDOW = { bottom: 1.35, top: 2.3, from: -3.9, to: 4.5 };
const COLOURS = {
  glass: 0x1b252b,
  dark: 0x18191b,
  tyre: 0x1b1b1c,
  rim: 0x8b8f92,
  lamp: 0xe3e6e6,
  tailLamp: 0x9a1712,
  indicator: 0xc8660f,
  rail: 0xd0a51e,
  plate: 0xe2d27a
};

// Upright sheet of glass between two corners. `points` run left to right as seen from outside.
function createPane([from, to], bottom, top) {
  return reflectSky(
    loft([bottom, top].map((y) => [from, to].map(([x, z]) => [x, y, z]))),
    0.9,
    2.6
  );
}

// Windows along one side, split by body-coloured posts, with doorways on the left.
function createSide(side) {
  const x = side * (HALF_WIDTH + 0.006);
  const ends = [
    [x, WINDOW.from],
    [x, WINDOW.to]
  ];
  const posts = [-2.75, -1.55, -0.35, 0.85, 2.05, 3.25].map((z) =>
    box(0.02, WINDOW.top - WINDOW.bottom, 0.09, side * (HALF_WIDTH + 0.004), 1.825, z)
  );
  const doors = side > 0 ? [] : [-3.72, 3.75];
  return {
    // The left side is seen from the other direction.
    glass: [createPane(side > 0 ? ends : ends.reverse(), WINDOW.bottom, WINDOW.top)],
    body: posts,
    dark: doors.map((z) => box(0.03, 1.95, 0.95, x, 1.4, z)),
    rail: doors.map((z) => box(0.03, 1.5, 0.035, x - 0.02, 1.4, z))
  };
}

// Lamps, windscreen, bumpers and mirrors.
function createEnds() {
  const front = FRONT - 0.008;
  const rear = REAR + 0.008;
  return {
    glass: [
      createPane(
        [
          [-1.08, front],
          [1.08, front]
        ],
        1.15,
        2.42
      ),
      createPane(
        [
          [0.95, rear],
          [-0.95, rear]
        ],
        1.5,
        2.35
      )
    ],
    dark: [
      box(2.3, 0.3, 0.12, 0, 0.45, FRONT),
      box(2.3, 0.26, 0.12, 0, 0.45, REAR),
      box(0.05, 1.27, 0.02, 0, 1.78, front),
      box(1.9, 0.36, 0.03, 0, 2.66, FRONT),
      box(1.3, 0.35, 0.03, 0, 0.92, rear),
      ...SIDES.flatMap((side) => [
        pole([side * 1.12, 2.45, FRONT], [side * 1.36, 2.35, FRONT - 0.22], 0.016),
        box(0.17, 0.34, 0.05, side * 1.36, 2.15, FRONT - 0.22),
        pole([side * 0.15, 1.17, FRONT - 0.03], [side * 0.8, 1.32, FRONT - 0.03], 0.012)
      ]),
      box(1.9, 0.5, 7.6, 0, 0.42, 0)
    ],
    lamp: SIDES.map((side) => box(0.34, 0.17, 0.04, side * 0.85, 0.8, FRONT)),
    tailLamp: SIDES.map((side) => box(0.15, 0.36, 0.04, side * 1.03, 0.98, REAR)),
    indicator: SIDES.flatMap((side) => [
      box(0.14, 0.1, 0.04, side * 1.06, 0.98, FRONT),
      box(0.15, 0.13, 0.04, side * 1.03, 1.26, REAR)
    ]),
    plate: [FRONT - 0.07, REAR + 0.07].map((z) => box(0.55, 0.13, 0.01, 0, 0.45, z))
  };
}

// Body as two painted halves, seen from the side as a tall box with a sloping front.
function createShell(isNear) {
  const bevel = isNear ? 0.05 : 0;
  const width = HALF_WIDTH * 2 - bevel * 2;
  const inset = bevel;
  return {
    body: [
      sideProfile(
        [
          [FRONT + inset, 0.4],
          [FRONT + inset, PAINT_LINE - bevel],
          [REAR - inset, PAINT_LINE - bevel],
          [REAR - inset, 0.4]
        ],
        width + bevel * 2,
        bevel
      )
    ],
    roof: [
      sideProfile(
        [
          [FRONT + inset, PAINT_LINE + bevel],
          [FRONT + inset, 2.8],
          [FRONT + 0.3, 3.0],
          [REAR - 0.25, 3.0],
          [REAR - inset, 2.85],
          [REAR - inset, PAINT_LINE + bevel]
        ],
        width + bevel * 2,
        bevel
      )
    ]
  };
}

// City bus heading for -z, in ordinary colours and with no operator's name on it.
export function createBus({ colour, roof, name, marathi }, isNear = true) {
  const colours = { ...COLOURS, body: colour, roof };
  const parts = [createShell(isNear), createEnds(), ...SIDES.map(createSide)];
  const wheels = SIDES.flatMap((side) =>
    AXLES.map((z) =>
      createHeavyWheel(
        { radius: WHEEL_RADIUS, width: 0.3, x: side * 1.07, side, z },
        isNear
      )
    )
  );
  const bus = new THREE.Group();
  bus.add(
    ...mergeColoured(colours, [...parts, ...wheels], 0.45).children,
    createContactShadow(3.3, 11.2, { y: 0.045, strength: 0.75 })
  );
  if (isNear) {
    bus.add(
      createTextBoard({
        text: `${name}  ${marathi}`,
        width: 1.8,
        height: 0.3,
        colour: '#ffb52e',
        background: '#15130f',
        place: [0, 2.66, FRONT - 0.025],
        isFacingBack: false
      })
    );
  }
  return bus;
}
