import { clamp } from '../../../shared/math.js';
import { readTable, sculpt } from './roundedShape.js';

// Heights of the joints of somebody of 1.74 m who stands with their arms down, and how far each
// one is from the middle. walkCycle.js and personPose.js bend the body there.
export const JOINTS = {
  hip: { x: 0.085, y: 0.92, z: 0 },
  knee: { x: 0.09, y: 0.5, z: 0 },
  ankle: { x: 0.092, y: 0.09, z: 0.01 },
  shoulder: { x: 0.178, y: 1.385, z: 0 },
  elbow: { x: 0.21, y: 1.09, z: 0 },
  wrist: { x: 0.22, y: 0.835, z: -0.004 },
  neck: { x: 0, y: 1.47, z: 0.01 }
};
// How far below the wrist and behind the palm the middle of a gripped bar is.
export const GRIP = { down: 0.092, back: 0.026 };

// The chest and shoulders below the clothes' collar, as [height, half width, how far the front and
// the back are from the middle].
const TORSOS = {
  man: [
    [0.92, 0.166, -0.124, 0.128],
    [1.04, 0.157, -0.116, 0.112],
    [1.15, 0.159, -0.112, 0.11],
    [1.26, 0.17, -0.117, 0.122],
    [1.33, 0.174, -0.112, 0.121],
    [1.385, 0.166, -0.093, 0.105],
    [1.42, 0.135, -0.07, 0.085],
    [1.446, 0.09, -0.055, 0.074],
    [1.47, 0.064, -0.05, 0.07]
  ],
  woman: [
    [0.92, 0.171, -0.114, 0.128],
    [1.0, 0.152, -0.104, 0.11],
    [1.08, 0.138, -0.098, 0.096],
    [1.17, 0.142, -0.109, 0.1],
    [1.25, 0.15, -0.132, 0.108],
    [1.32, 0.153, -0.114, 0.108],
    [1.38, 0.146, -0.086, 0.094],
    [1.42, 0.115, -0.066, 0.08],
    [1.446, 0.08, -0.052, 0.07],
    [1.47, 0.059, -0.046, 0.066]
  ]
};

const getTable = ({ isWoman }) => TORSOS[isWoman ? 'woman' : 'man'];

// A point on the clothes round the chest. `angle` starts at the middle of the front and goes
// round to the right.
export function getTorsoPoint(kind, angle, y, lift = 0) {
  const [, halfWidth, front, back] = readTable(getTable(kind), y);
  const facing = Math.cos(angle);
  const depth = facing > 0 ? lift - front : back + lift;
  // A chest is a little boxier than an oval.
  const across = Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.88;
  const out = Math.sign(facing) * Math.abs(facing) ** 0.9;
  return [across * (halfWidth + lift), y, -out * depth];
}

// How far in front, or at the back, the clothes are at (x, y).
export function getTorsoZ(kind, x, y, isBack = false) {
  const halfWidth = readTable(getTable(kind), y)[1];
  const across = Math.min(0.985, Math.abs(x) / halfWidth) ** (1 / 0.88);
  const angle = Math.asin(across);
  return getTorsoPoint(kind, isBack ? Math.PI - angle : angle, y)[2];
}

// Darker under the arms and towards the sides, where less light gets.
export function getTorsoTint(x, y) {
  const side = Math.min(1, Math.max(0, (Math.abs(x) - 0.1) / 0.07));
  const belowShoulder = y < 1.34 ? 1 : Math.max(0, (1.39 - y) / 0.05);
  const shade = 1 - 0.3 * side * belowShoulder;
  return [shade, shade, shade];
}

// Lowers the front of the neckline by `dip` metres.
export function dipNeckline([x, y, z], dip) {
  const share = clamp((y - 1.4) / 0.07, 0, 1) * clamp((0.03 - z) / 0.07, 0, 1);
  return [x, y - dip * share, z];
}

const TORSO_ROWS = {
  detailed: [0.92, 1.0, 1.08, 1.17, 1.25, 1.32, 1.36, 1.39, 1.42, 1.446, 1.47],
  plain: [0.92, 1.08, 1.25, 1.37, 1.42, 1.47]
};

// Rings round the chest from the hips to the neck.
// `neckDip` is how much lower the neckline is in front, for clothes without a collar.
export function getTorsoRows(kind, sides, isDetailed, neckDip = 0) {
  const heights = TORSO_ROWS[isDetailed ? 'detailed' : 'plain'];
  return heights.map((y) =>
    Array.from({ length: sides }, (_, i) =>
      // Rows start at the left and go round by the front, as `sculpt` needs.
      dipNeckline(getTorsoPoint(kind, -Math.PI + (i / sides) * Math.PI * 2, y), neckDip)
    )
  );
}

// A piece of cloth sewn flat onto the chest: a pocket, a button strip or a belt loop. Its edges
// are heights and distances from the middle.
export function createPatch(kind, { left, right, bottom, top, lift = 0.003, steps = 3 }) {
  const rowAt = (y, out) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const x = left + ((right - left) * i) / steps;
      return [x, y, getTorsoZ(kind, x, y) - out];
    });
  const heights = [bottom, (bottom + top) / 2, top];
  const rim = 0.002;
  return sculpt(
    [
      rowAt(bottom - rim, -0.002),
      ...heights.map((y) => rowAt(y, lift)),
      rowAt(top + rim, -0.002)
    ],
    {
      isClosed: false,
      getTint: (x, y) => (y < bottom || y > top ? [0.8, 0.8, 0.8] : [1, 1, 1])
    }
  );
}
