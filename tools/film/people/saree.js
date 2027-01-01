import * as THREE from 'three';
import { easeBetween, lerp } from '../../../shared/math.js';
import { finishCloth, getRowsDistance, getSleeve } from './cloth.js';
import { carve, cut, join, limb, noise } from './field.js';
import { mirrorJoints, SIDES } from './figure.js';

// A cotton saree with a woven border over a blouse, for somebody who stands with her feet at 0 and looks to -z.

const [SAREE, BORDER, LINE, BLOUSE, WAIST] = [
  0x23423a, 0x9a7530, 0x5a1f26, 0x5b2a2f, 0x7a5d4a
].map((hex) => new THREE.Color(hex));

// Rows of the body in a blouse and of the saree below it, as in cloth.js.
const BODY = [
  [0.88, 0.166, 0.124, 0.13],
  [0.95, 0.166, 0.132, 0.118],
  [1.02, 0.158, 0.124, 0.11],
  [1.08, 0.152, 0.12, 0.108],
  [1.14, 0.152, 0.122, 0.108],
  [1.2, 0.149, 0.108, 0.112],
  [1.25, 0.138, 0.086, 0.106],
  [1.285, 0.11, 0.066, 0.096],
  [1.31, 0.076, 0.054, 0.082]
];
const SKIRT = [
  [0.02, 0.182, 0.172, 0.16],
  [0.25, 0.172, 0.145, 0.148],
  [0.5, 0.17, 0.13, 0.144],
  [0.72, 0.182, 0.132, 0.15],
  [0.84, 0.182, 0.138, 0.146],
  [0.93, 0.18, 0.15, 0.137],
  [0.965, 0.175, 0.146, 0.13]
];
const HEM = 0.02;
// The end of the pallu on her back: its middle, half width, and lowest and highest height.
const BACK = { x: -0.1, half: 0.078, low: 0.52, high: 1.3 };

// Where a place on her front lies on the pallu, which goes from her right hip up over her left shoulder: `along` it from 0
// to 1, and `across` it from -1 at the lower edge to 1 at the upper one, with half the `width` of it there.
function getPalluPlace(x, y) {
  const along = Math.min(
    1.1,
    Math.max(0, (-0.51 * (x - 0.12) + 0.86 * (y - 0.93)) / 0.42)
  );
  const aside = 0.86 * (x + 0.102) + 0.51 * (y - 1.285);
  const [low, high] = [lerp(-0.23, -0.05, along), lerp(0.13, 0.05, along ** 1.4)];
  return {
    along,
    across: ((aside - low) / (high - low)) * 2 - 1,
    width: (high - low) / 2
  };
}

function getNeckline(x, f) {
  const aside = Math.min(1, Math.abs(x) / 0.085);
  return f > 0 ? lerp(1.212, 1.31, aside ** 2.5) : lerp(1.225, 1.31, aside ** 3);
}

// The blouse with its sleeves, the bare waist, and the pallu over it.
function createBlouseField(joints) {
  const arms = SIDES.map((side) => ({ side, ...mirrorJoints(joints, side) }));
  return (x, y, z) => {
    const f = -z;
    let d = getRowsDistance(x, y, f, BODY);
    const chest = limb(
      Math.abs(x),
      y,
      f,
      [0.066, 1.128, 0.068],
      [0.068, 1.1, 0.064],
      0.052,
      0.05
    );
    d = join(d, chest, 0.05);
    d = cut(d, getNeckline(x, f) - y, 0.004);
    for (const arm of arms)
      if (x * arm.side > 0.05)
        d = join(
          d,
          getSleeve(x, y, z, arm, { share: 0.6, loose: 0.011, side: arm.side }),
          0.035
        );
    let covered = 0;
    if (f > -0.03) {
      const { along, across } = getPalluPlace(x, y);
      const isOn =
        easeBetween(-1.04, -0.98, across) *
        easeBetween(1.04, 0.98, across) *
        easeBetween(-0.03, 0, f);
      // Its folds come together at the shoulder.
      const folds =
        0.0042 *
        easeBetween(0, 0.5, along) *
        Math.sin(across * 13 + 1.3 * noise(across * 2, along * 3, 4));
      d -= isOn * (0.0085 + folds);
      covered = isOn;
    }
    // The blouse ends above the waist.
    d -= 0.003 * (1 - covered) * easeBetween(1.028, 1.034, y);
    d += 0.0016 * noise(x * 22, y * 55 + Math.abs(x) * 40, z * 22);
    // The way along a row is not quite the distance.
    return d * 0.85;
  };
}

// Small flowers in rows, seen on cloth at `u`, `v` metres: 1 on a flower.
function getFlower(u, v) {
  const row = Math.round(v / 0.045);
  const shift = (row & 1) * 0.5;
  const middle = (Math.round(u / 0.05 - shift) + shift) * 0.05;
  const [du, dv] = [u - middle, v - row * 0.045];
  const petals = 0.0042 + 0.0014 * Math.cos(Math.atan2(dv, du) * 5);
  return 1 - easeBetween(petals - 0.001, petals + 0.001, Math.hypot(du, dv));
}

// The woven border: a band of dull gold with diamonds between two lines. `share` goes from 0 to 1 over it.
function paintBorder(tone, share, along) {
  if (share < 0 || share > 1) return;
  const step = (((along / 0.022) % 1) + 1) % 1;
  if (share < 0.14 || share > 0.86) tone.lerp(LINE, 0.9);
  else if (Math.abs(step - 0.5) + Math.abs(share - 0.5) < 0.42) tone.lerp(LINE, 0.55);
  else tone.lerp(BORDER, 0.8);
}

function paintBlouse(x, y, z, open) {
  const tone = (y < 1.031 ? WAIST : BLOUSE).clone();
  const { along, across, width } = getPalluPlace(x, y);
  if (z < 0.015 && Math.abs(across) < 1.01) {
    tone.copy(SAREE).lerp(BORDER, 0.7 * getFlower(across * width, along * 0.42));
    for (const side of SIDES)
      paintBorder(tone, ((1 - side * across) * width) / 0.036, along * 0.42);
  }
  return finishCloth(tone, x, y, z, open);
}

// The saree round the legs: pleats in the middle of the front, and long folds elsewhere.
function getSkirt(x, y, z) {
  const f = -z;
  const angle = Math.atan2(x, f);
  const front = easeBetween(0.62, 0.42, Math.abs(angle + 0.05));
  const loose = easeBetween(0.95, 0.6, y);
  const pleat = ((angle + 0.05) * 9.5 + 20) % 1;
  const pleats =
    (0.5 + 0.5 * loose) *
    0.011 *
    (easeBetween(0, 0.82, pleat) * easeBetween(1, 0.86, pleat) - 0.5);
  const folds = loose * 0.009 * noise(angle * 2.6 + y * 1.4, y * 1.1, 3);
  // Cloth that is tucked in at the waist pulls to the side.
  const pulled =
    0.0022 *
    noise(angle * 3 - y * 9, y * 9 + angle * 5, 8) *
    easeBetween(0.6, 0.85, y) *
    easeBetween(0.95, 0.9, y);
  const d = getRowsDistance(x, y, f, SKIRT, 2.1) - pulled;
  return (d - lerp(folds, pleats, front) * easeBetween(0.965, 0.91, y)) * 0.72;
}

function paintSkirt(x, y, z, open) {
  const around = Math.atan2(x, -z) * 0.17;
  const tone = SAREE.clone().lerp(BORDER, 0.7 * getFlower(around, y));
  paintBorder(tone, (y - HEM) / 0.055, around);
  return finishCloth(tone, x, y, z, open);
}

// How far back the body reaches at a height.
function getBackReach(x, y) {
  let [low, high] = [0, 0.3];
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2;
    if (getRowsDistance(x, y, -middle, BODY) < 0) low = middle;
    else high = middle;
  }
  return low;
}

// The end of the pallu, which hangs down from the left shoulder.
function getBack(x, y, z) {
  const aside = x - BACK.x;
  const across = aside / BACK.half;
  const reach =
    getBackReach(Math.max(-0.12, x), Math.min(1.3, Math.max(0.88, y))) +
    0.02 * easeBetween(0.95, 0.8, y);
  const folds =
    0.007 *
    Math.sin(across * 8 + 0.8 * noise(across, y * 2, 1)) *
    easeBetween(1.31, 1.1, y);
  const away = Math.abs(z - reach - 0.013 - folds) - 0.0032;
  const edge = Math.abs(aside) - BACK.half - 0.012 * noise(y * 4, 2, 2);
  return Math.max(away, edge, y - BACK.high, BACK.low - y) * 0.7;
}

function paintBack(x, y, z, open) {
  const tone = SAREE.clone().lerp(BORDER, 0.7 * getFlower(x, y));
  paintBorder(tone, (BACK.half - Math.abs(x - BACK.x)) / 0.03, y);
  paintBorder(tone, (y - BACK.low) / 0.09, x);
  return finishCloth(tone, x, y, z, open);
}

// All cloth of her as shapes { blouse, skirt, back }.
export const createSaree = (joints) => ({
  blouse: carve(
    createBlouseField(joints),
    { from: [-0.34, 0.87, -0.22], to: [0.34, 1.34, 0.17] },
    0.002,
    paintBlouse
  ),
  skirt: carve(
    getSkirt,
    { from: [-0.23, 0, -0.2], to: [0.23, 0.99, 0.2] },
    0.0024,
    paintSkirt
  ),
  back: carve(
    getBack,
    { from: [-0.21, 0.49, 0], to: [0.01, 1.33, 0.2] },
    0.002,
    paintBack
  )
});
