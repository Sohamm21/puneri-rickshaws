import * as THREE from 'three';
import { easeBetween, lerp } from '../../../shared/math.js';
import { bump, carve, join, limb, noise, oval } from './field.js';
import { aimDown, mirrorJoints } from './figure.js';

// Arms with hands. A hand hangs down with its palm towards the thigh, as those of the game do: the wrist is at 0, the
// fingers go to -y, and the thumb is in front, at -z. `side` is -1 for the left one.
const FINGERS = [
  { across: -0.0295, drop: 0, length: 0.068, radius: 0.0083, bends: 0.8 },
  { across: -0.0095, drop: 0.004, length: 0.0755, radius: 0.0085, bends: 0.95 },
  { across: 0.0105, drop: 0, length: 0.0705, radius: 0.0081, bends: 1.1 },
  { across: 0.0285, drop: -0.008, length: 0.055, radius: 0.0071, bends: 1.3 }
];
const KNUCKLES = 0.088;
// How long the three parts of a finger are, as shares, and how far each bends towards the palm, in radians.
const PARTS = [
  [0.46, 0.24],
  [0.3, 0.42],
  [0.24, 0.3]
];
const THUMB = [
  [0.004, -0.024, -0.021, 0.0135],
  [0.013, -0.056, -0.044, 0.0104],
  [0.019, -0.083, -0.054, 0.0095],
  [0.021, -0.104, -0.0555, 0.0075]
];
const PALM = new THREE.Color(0xb08a74);
const NAIL = new THREE.Color(0xbd9684);

// The joints of all fingers as lists of [x, y, z], bent by `curl` times what they are at rest, and `spread` apart.
function layFingers(side, { curl, spread = 0 }) {
  return FINGERS.map(({ across, drop, length, radius, bends }) => {
    let angle = 0;
    const points = [[0, -KNUCKLES - drop, across]];
    for (const [share, bend] of PARTS) {
      angle += bend * bends * curl;
      const [x, y, z] = points.at(-1);
      points.push([
        x - side * Math.sin(angle) * share * length,
        y - Math.cos(angle) * share * length,
        z + across * share * (0.1 + 4 * spread)
      ]);
    }
    return { points, radius };
  });
}

// How far a place in the hand is from its surface.
function getHand(x, y, z, side, fingers) {
  const inwards = -side * x;
  let d = limb(x, y, z, [0, 0.012, 0], [0, -0.02, 0], 0.0205, 0.02);
  // The bones of the palm, and its two cushions.
  for (const { points, radius } of fingers) {
    const bone = limb(
      x,
      y,
      z,
      [0, -0.014, points[0][2] * 0.5],
      points[0],
      0.0135,
      radius + 0.0022
    );
    d = join(d, bone, 0.012);
  }
  d = join(d, oval(inwards - 0.009, y + 0.038, z + 0.019, 0.0125, 0.027, 0.0155), 0.012);
  d = join(d, oval(inwards - 0.008, y + 0.048, z - 0.02, 0.01, 0.03, 0.0125), 0.012);
  let thumb = 1;
  for (let i = 0; i < 3; i++) {
    const [from, to] = [THUMB[i], THUMB[i + 1]];
    thumb = join(thumb, limb(inwards, y, z, from, to, from[3], to[3]), 0.004);
  }
  d = join(d, thumb, 0.009);
  let tips = 1;
  for (const { points, radius } of fingers) {
    let finger = limb(x, y, z, points[0], points[1], radius + 0.0008, radius);
    finger = join(
      finger,
      limb(x, y, z, points[1], points[2], radius, radius * 0.93),
      0.003
    );
    finger = join(
      finger,
      limb(x, y, z, points[2], points[3], radius * 0.93, radius * 0.78),
      0.003
    );
    // Fingers touch, but do not melt together.
    tips = Math.min(tips, finger);
  }
  return join(d, tips, 0.0055) + 0.0003 * noise(x * 150, y * 60, z * 170);
}

// Changes the `tone` of the skin at a place of the hand: a paler palm, darker knuckles, and nails.
function paintHand(tone, x, y, z, side, fingers) {
  const inwards = -side * x;
  tone.lerp(PALM, 0.4 * easeBetween(0.004, 0.012, inwards) * easeBetween(0.02, -0.02, y));
  for (const { points, radius } of fingers) {
    for (const [px, py, pz] of points.slice(0, 3)) {
      const isNear = Math.hypot(x - px, y - py, z - pz) < radius + 0.006;
      if (isNear && inwards < -side * px)
        tone.multiplyScalar(1 - 0.18 * bump(y - py, 0.0035));
    }
    const [tx, ty, tz] = points[3];
    const isNail =
      Math.abs(z - tz) < radius * 0.6 &&
      Math.abs(y - ty) < 0.0062 &&
      inwards < -side * tx - radius * 0.35;
    if (isNail) tone.lerp(NAIL, 0.6);
  }
}

// One arm of a `side` from inside of the sleeve down to the fingertips, as one shape. `grasp` is that of layFingers, `skin`
// a colour, and `thickness` how strong it is.
export function createArm(joints, side, { grasp, skin, thickness = 1 }) {
  const { shoulder, elbow, wrist } = mirrorJoints(joints, side);
  const way = new THREE.Vector3(...wrist).sub(new THREE.Vector3(...elbow)).normalize();
  const { elements: m } = new THREE.Matrix4().makeRotationFromQuaternion(aimDown(way));
  const toHand = (x, y, z) => {
    const [dx, dy, dz] = [x - wrist[0], y - wrist[1], z - wrist[2]];
    return [0, 4, 8].map((i) => dx * m[i] + dy * m[i + 1] + dz * m[i + 2]);
  };
  const fingers = layFingers(side, grasp);
  const base = new THREE.Color(skin);
  // Its upper end stays hidden in the sleeve.
  const start = shoulder.map((value, i) => lerp(value, elbow[i], 0.3));
  const belly = elbow.map((value, i) => lerp(value, wrist[i], 0.28));
  const thick = (radius) => radius * thickness;
  const field = (x, y, z) => {
    const upper = limb(x, y, z, start, elbow, thick(0.044), thick(0.0355));
    const lower = join(
      limb(x, y, z, elbow, belly, thick(0.0345), thick(0.036)),
      limb(x, y, z, belly, wrist, thick(0.0355), thick(0.0225)),
      0.02
    );
    const d = join(upper, lower, 0.012);
    const [hx, hy, hz] = toHand(x, y, z);
    if (hy > 0.06) return d;
    return join(d, getHand(hx, hy, hz, side, fingers), 0.014);
  };
  const paint = (x, y, z, open) => {
    const tone = base.clone();
    tone.multiplyScalar(1 + 0.06 * noise(x * 50, y * 50, z * 50));
    paintHand(tone, ...toHand(x, y, z), side, fingers);
    // Light that goes through skin keeps creases red instead of black.
    const shade = lerp(0.42, 1, open);
    return { r: tone.r * lerp(0.55, 1, open), g: tone.g * shade, b: tone.b * shade };
  };
  const tip = wrist.map((value, i) => value + way.toArray()[i] * 0.14);
  const all = [shoulder, elbow, wrist, tip];
  const bounds = {
    from: [0, 1, 2].map((i) => Math.min(...all.map((point) => point[i])) - 0.075),
    to: [0, 1, 2].map((i) => Math.max(...all.map((point) => point[i])) + 0.075)
  };
  return carve(field, bounds, 0.0014, paint);
}
