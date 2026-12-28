import { clamp, lerp } from '../../../shared/math.js';
import { box } from '../../geometry.js';
import { GRIP, JOINTS } from './bodyShape.js';
import { createCloseHand, getCloseForearm } from './closeHand.js';
import { sculpt, sculptAlong, tint } from './roundedShape.js';

const SIDES = [-1, 1];
// Four fingers, from the first to the last: [how far from the middle of the hand, length].
const FINGERS = [
  [-0.029, 0.072],
  [-0.01, 0.081],
  [0.009, 0.076],
  [0.0265, 0.06]
];
// How far fingers go round a gripped bar.
const GRIP_RADIUS = 0.0255;

const darken = (shade) => [shade, shade * 0.95, shade * 0.93];

// Fingers hanging down, bent a little towards the thigh.
function addRelaxedFingers(add, colour, side, swing, sides) {
  const top = JOINTS.wrist.y - 0.078;
  const x = side * (JOINTS.wrist.x + 0.002);
  for (const [z, length] of FINGERS) {
    const finger = sculptAlong(
      [
        [x, top - length, z * 0.8 - 0.014, 0.0035],
        [x + side * 0.004, top - length + 0.006, z * 0.82 - 0.014, 0.0066],
        [x + side * 0.004, top - length * 0.5, z * 0.92 - 0.012, 0.0078],
        [x, top + 0.012, z - 0.01, 0.0085]
      ].map(([px, ...rest], i) => [px - side * [0.02, 0.018, 0.005, 0][i], ...rest]),
      { sides }
    );
    add(colour, finger, swing);
  }
  const thumb = [
    [side * 0.203, top - 0.012, -0.062, 0.0045],
    [side * 0.206, top - 0.004, -0.06, 0.0082],
    [side * 0.211, top + 0.03, -0.049, 0.0095],
    [side * 0.217, top + 0.064, -0.026, 0.013]
  ];
  add(colour, sculptAlong(thumb, { sides }), swing);
}

// Fingers closed round a bar that goes across behind the palm.
function addGrippingFingers(add, colour, side, swing, sides) {
  const middle = { y: JOINTS.wrist.y - GRIP.down, z: JOINTS.wrist.z + GRIP.back };
  // Angles start behind the bar, and the fingers go down the front and round below it.
  const curl = (x, angles, radius, thickness) =>
    angles.map((angle, i) => [
      x,
      middle.y + Math.sin(angle) * radius,
      middle.z - Math.cos(angle) * radius,
      thickness * [0.62, 0.92, 1, 1.05, 1.08][i]
    ]);
  for (const [across] of FINGERS) {
    const x = side * JOINTS.wrist.x + across;
    const path = curl(x, [-3.9, -3.1, -2.1, -1.0, 0.25], GRIP_RADIUS, 0.0088);
    add(colour, sculptAlong(path, { sides }), swing);
  }
  const inner = side * (JOINTS.wrist.x - 0.036);
  const thumb = [
    [inner - side * 0.004, middle.y - 0.012, middle.z + 0.024, 0.006],
    [inner - side * 0.006, middle.y + 0.012, middle.z + 0.027, 0.0095],
    [inner - side * 0.004, middle.y + 0.034, middle.z + 0.008, 0.0105],
    [inner + side * 0.014, middle.y + 0.066, middle.z - 0.018, 0.014]
  ];
  add(colour, sculptAlong(thumb, { sides }), swing);
}

// Hand below the wrist. Palms face the thighs, or backwards when they hold a bar.
function addHand(shape, colour, side, swing) {
  const { add, rounded, isDetailed, isClose, isGripping, thumbTip } = shape;
  if (isClose && isGripping) {
    add(colour, createCloseHand(side, side < 0 ? thumbTip : undefined), swing);
    return;
  }
  const { x, y, z } = JOINTS.wrist;
  const [thin, wide] = [0.0135, 0.04];
  const across = isGripping ? [wide, thin] : [thin, wide];
  const ring = (drop, share, thickness = 1, shift = 0) => [
    side * x,
    y - drop,
    z + (isGripping ? shift : -shift),
    across[0] * (isGripping ? share : thickness),
    across[1] * (isGripping ? thickness : share)
  ];
  if (!isDetailed) {
    add(
      colour,
      rounded([ring(0.15, 0.5, 0.6), ring(0.07, 1), ring(-0.02, 0.6, 1.5)]),
      swing
    );
    return;
  }
  const palm = [
    ring(0.094, 0.86, 0.5),
    ring(0.084, 0.98, 0.85),
    ring(0.05, 1, 1.05),
    ring(0.018, 0.78, 1.2),
    ring(-0.012, 0.62, 1.42)
  ];
  add(colour, rounded(palm, 10), swing);
  const sides = isClose ? 7 : 4;
  if (isGripping) addGrippingFingers(add, colour, side, swing, sides);
  else addRelaxedFingers(add, colour, side, swing, sides);
}

// How far from the middle an arm is, and how thick its sleeve, from the elbow up: [height, middle,
// half width, half depth].
const UPPER_ARM = [
  [1.09, 0.21, 0.046, 0.05],
  [1.19, 0.206, 0.048, 0.053],
  [1.28, 0.2, 0.049, 0.056],
  [1.335, 0.193, 0.048, 0.058],
  [1.375, 0.181, 0.045, 0.056],
  [1.4, 0.163, 0.042, 0.052],
  [1.417, 0.136, 0.03, 0.043],
  [1.427, 0.108, 0.014, 0.028]
];

// How far from the middle the forearm is at a height. It is straight above the wrist up to 0.9 m.
const getForearmMiddle = (y) => lerp(0.22, 0.21, clamp((y - 0.9) / 0.19, 0, 1));

// Arms and hands with their sleeves. Skin starts just inside the sleeve, so there is nothing
// underneath to poke through.
export function addArms(shape, { sleeveColour, sleeveEnd, swingFor }) {
  const { add, rounded, isDetailed, isWoman, hasGloves } = shape;
  const isCloseGrip = shape.isClose && shape.isGripping;
  const size = isWoman ? 0.87 : 1;
  const shift = isWoman ? 0.018 : 0;
  // Sun gloves reach up into the sleeves.
  const colour = hasGloves ? 'gloves' : 'skin';
  const isLong = sleeveEnd < JOINTS.elbow.y;
  for (const side of SIDES) {
    const swing = swingFor(side);
    const ring = (y, x, halfWidth, halfDepth = halfWidth + 0.003) => {
      const inward = shift * Math.max(0, Math.min(1, (y - 0.84) / 0.4));
      return [side * (x - inward), y, 0, halfWidth * size, halfDepth * size];
    };
    const belowElbow = isCloseGrip
      ? getCloseForearm().map(([y, ...halves]) => ring(y, getForearmMiddle(y), ...halves))
      : [
          ring(0.825, 0.22, 0.02, 0.027),
          ring(0.87, 0.22, 0.0215, 0.028),
          ring(0.93, 0.218, 0.028, 0.031),
          ring(1.0, 0.215, 0.036, 0.039),
          ring(1.05, 0.212, 0.0385, 0.041),
          ring(JOINTS.elbow.y, 0.21, 0.036, 0.038)
        ];
    const forearm = [
      ...belowElbow,
      ring(1.14, 0.209, 0.038, 0.041),
      ring(1.24, 0.205, 0.041, 0.046)
    ];
    // A few centimetres go up inside the sleeve.
    const covered = forearm.filter(
      (_, i) => i === 0 || forearm[i - 1][1] < sleeveEnd + 0.01
    );
    add(colour, rounded(covered, isCloseGrip ? 16 : 9), swing);
    addHand(shape, colour, side, swing);

    const cuff = isLong ? [0.218, 0.031, 0.036] : [0.2075, 0.052, 0.057];
    const upper = UPPER_ARM.filter(([y]) => y > sleeveEnd + 0.02);
    const sleeve = [
      // The hem is turned in, which shows as a dark edge.
      ...(isDetailed
        ? [ring(sleeveEnd + 0.014, cuff[0], cuff[1] * 0.8, cuff[2] * 0.8)]
        : []),
      ring(sleeveEnd, ...cuff),
      ...(isDetailed ? [ring(sleeveEnd + 0.018, ...cuff)] : []),
      ...(isLong ? [ring(1.01, 0.215, 0.042, 0.046)] : []),
      ...upper.map((row) => ring(...row))
    ];
    const getTint = (x, y) => {
      const isInside = Math.abs(x) < 0.185 && y < 1.36;
      return darken(isInside ? 0.78 : 1);
    };
    add(sleeveColour, rounded(sleeve, 11, 5, getTint), swing);
  }
  add('phone', box(0.07, 0.145, 0.009, 0.21, 0.76, -0.07), swingFor(1));
}

// Outline of a foot from the heel to the toes: [z, half width].
const SOLE = [
  [0.07, 0.018],
  [0.055, 0.032],
  [0.01, 0.034],
  [-0.06, 0.037],
  [-0.12, 0.045],
  [-0.16, 0.038],
  [-0.183, 0.018]
];

// Flat slab in the shape of a foot, `grow` metres larger all round.
function createSole(side, bottom, top, grow) {
  const outline = [
    ...SOLE.map(([z, half]) => [half + grow, z + Math.sign(z) * grow]).reverse(),
    ...SOLE.map(([z, half]) => [-half - grow, z + Math.sign(z) * grow])
  ];
  const x = side * JOINTS.ankle.x;
  const rowAt = (y, share) => outline.map(([out, z]) => [x + out * share, y, z * share]);
  return sculpt([rowAt(bottom, 1), rowAt(top, 1), rowAt(top + 0.001, 0.1)]);
}

// Foot, or the upper of a shoe, from the toes up to the ankle.
function createFoot(rounded, side, { grow, instep }) {
  const x = side * JOINTS.ankle.x;
  return rounded(
    [
      [x, 0.012, -0.056, 0.039 + grow, 0.12 + grow],
      [x, 0.03, -0.053, 0.041 + grow, 0.118 + grow],
      [x, 0.05 + instep, -0.03, 0.037 + grow, 0.092 + grow],
      [x, 0.072 + instep, -0.006, 0.034 + grow, 0.062 + grow],
      [x, 0.1, 0.012, 0.032 + grow, 0.043 + grow],
      [x, 0.14, 0.014, 0.031, 0.037]
    ],
    11
  );
}

// Shoes with their own soles, or chappals with straps over bare feet.
export function addFootwear({ add, rounded, isDetailed }, colour, swingFor) {
  const isOpen = colour === 'sandals';
  for (const side of SIDES) {
    const swing = swingFor(side);
    const foot = createFoot(rounded, side, { grow: isOpen ? 0 : 0.004, instep: 0 });
    add(isOpen ? 'skin' : colour, foot, swing);
    if (!isDetailed) continue;
    add(isOpen ? colour : 'soles', createSole(side, 0, 0.018, 0.004), swing);
    if (!isOpen) continue;
    const x = side * JOINTS.ankle.x;
    for (const edge of SIDES) {
      const strap = [
        [x, 0.034, -0.135, 0.006],
        [x + edge * 0.024, 0.052, -0.105, 0.0085],
        [x + edge * 0.043, 0.03, -0.062, 0.009]
      ];
      add(colour, sculptAlong(strap, { sides: 4, across: [0, 0, 1] }), swing);
    }
  }
}

// Trouser legs: [height, distance from the middle, z, half width, half depth].
const LEG = [
  [0.045, 0.092, 0.006, 0.053, 0.068],
  [0.1, 0.092, 0.01, 0.052, 0.063],
  [0.28, 0.092, 0.014, 0.056, 0.065],
  [0.42, 0.091, 0.006, 0.053, 0.059],
  [0.5, 0.09, -0.004, 0.056, 0.062],
  [0.58, 0.089, -0.004, 0.061, 0.068],
  [0.7, 0.087, 0, 0.071, 0.08],
  [0.82, 0.084, 0.004, 0.08, 0.092],
  [0.93, 0.078, 0.004, 0.08, 0.098]
];

export function addTrousers({ add, rounded, isDetailed, isWoman }, colour, swingFor) {
  const size = colour === 'leggings' ? 0.82 : isWoman ? 0.93 : 1;
  for (const side of SIDES) {
    const rows = isDetailed ? LEG : LEG.filter((_, i) => i % 2 === 0);
    const rings = rows.map(([y, x, z, halfWidth, halfDepth]) => [
      side * x,
      y,
      z,
      halfWidth * size,
      halfDepth * size
    ]);
    if (isDetailed) {
      const [x, y, z, halfWidth, halfDepth] = rings[0];
      rings.unshift([x, y + 0.012, z, halfWidth * 0.8, halfDepth * 0.8]);
    }
    const leg = rounded(rings, 11, 5);
    // Less light gets between the legs.
    tint(leg, (x, y) => darken(Math.abs(x) < 0.06 && y > 0.3 ? 0.72 : 1));
    add(colour, leg, swingFor(side));
  }
}
