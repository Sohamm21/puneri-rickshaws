import { clamp, lerp } from '../../../shared/math.js';
import { readTable } from './roundedShape.js';

// The shape of a head and neck, for somebody of 1.74 m who faces -z. Everything on the face is
// placed with it, so that brows, lids and hair lie on the skin.

// From the neck to the crown: [height in front, height at the back, half width, how far the front
// and the back are from the middle]. The jaw is lower in front than at the back.
const SKULL = [
  [1.4, 1.43, 0.066, -0.045, 0.075],
  [1.455, 1.475, 0.056, -0.04, 0.066],
  [1.493, 1.52, 0.054, -0.04, 0.066],
  [1.502, 1.535, 0.05, -0.066, 0.069],
  [1.51, 1.545, 0.054, -0.081, 0.073],
  [1.525, 1.556, 0.06, -0.087, 0.079],
  [1.543, 1.568, 0.0635, -0.0865, 0.084],
  [1.56, 1.58, 0.0665, -0.088, 0.089],
  [1.578, 1.595, 0.069, -0.0895, 0.093],
  [1.6, 1.61, 0.0715, -0.09, 0.097],
  [1.622, 1.627, 0.073, -0.09, 0.1],
  [1.64, 1.643, 0.074, -0.0915, 0.102],
  [1.66, 1.66, 0.0745, -0.0905, 0.102],
  [1.685, 1.685, 0.072, -0.084, 0.098],
  [1.708, 1.708, 0.063, -0.07, 0.088],
  [1.725, 1.725, 0.047, -0.049, 0.07],
  [1.736, 1.736, 0.025, -0.021, 0.038],
  [1.739, 1.739, 0.002, 0.007, 0.011]
];
const MIDDLE_Z = 0.008;
export const EYE = { x: 0.0315, y: 1.6215 };
const NOSE = { top: 1.634, tip: 1.586, base: 1.572 };

// A soft bump of height 1 around (x, y), `width` and `height` wide.
function bump(x, y, atX, atY, width, height) {
  return Math.exp(-(((x - atX) / width) ** 2) - ((y - atY) / height) ** 2);
}

// How far the nose stands out from the face.
function getNose(x, y) {
  if (y > NOSE.top + 0.01 || y < NOSE.base) return 0;
  const down = clamp((NOSE.top - y) / (NOSE.top - NOSE.tip), 0, 1);
  const under = clamp((y - NOSE.base) / (NOSE.tip - NOSE.base), 0, 1);
  const bridge = lerp(0.003, 0.021, down ** 1.15) * Math.sqrt(under);
  const wings = 0.008 * bump(x, y, 0.0115, 1.582, 0.006, 0.007);
  return bridge * Math.exp(-((x / lerp(0.0065, 0.0095, down)) ** 2)) + wings;
}

// How far the features stand out from a plain oval face. Both halves are the same.
function getFeatures(side, y) {
  const x = Math.abs(side);
  return (
    getNose(x, y) +
    0.0045 * bump(x, y, 0.028, 1.6405, 0.022, 0.007) -
    0.0075 * bump(x, y, EYE.x - 0.002, EYE.y, 0.015, 0.0105) +
    0.0035 * bump(x, y, 0.046, 1.6, 0.015, 0.012) -
    0.003 * bump(x, y, 0.045, 1.562, 0.014, 0.014) +
    0.0045 * bump(x, y, 0, 1.558, 0.024, 0.016) +
    0.003 * bump(x, y, 0, 1.5625, 0.017, 0.0032) -
    0.0022 * bump(x, y, 0, 1.5575, 0.022, 0.0016) +
    0.004 * bump(x, y, 0, 1.5525, 0.014, 0.0036) -
    0.003 * bump(x, y, 0, 1.5425, 0.018, 0.005) +
    0.0055 * bump(x, y, 0, 1.522, 0.017, 0.01)
  );
}

// How far a cloth stands out that hangs from the nose over the mouth and the chin.
function getDrape(x, y) {
  const above = y - NOSE.tip;
  const height =
    above > 0
      ? Math.exp(-((above / 0.02) ** 2))
      : lerp(0.35, 1, Math.exp(-((above / 0.035) ** 2)));
  return 0.023 * height * Math.exp(-((x / 0.024) ** 2));
}

// How much higher a row of the skull is at the back than in front.
function getRowRise(height) {
  return lerp(0.03, 0, clamp((height - 1.53) / 0.12, 0, 1));
}

// The row, named by its height in front, that is `height` high `around` radians from the middle of
// the face.
export function getRowAt(around, height) {
  return height - ((1 - Math.cos(around)) / 2) * getRowRise(height);
}

// A point `lift` metres above an oval head, whose face stands out by `getRelief(x, y)`.
function getHeadPoint(around, frontY, lift, getRelief) {
  const [, backY, halfWidth, front, back] = readTable(SKULL, frontY);
  const facing = Math.cos(around);
  const across = Math.sin(around);
  // Near the crown the skin faces up, so hair grows upwards.
  const upwards = lift * (1 - 0.75 * Math.min(1, halfWidth / 0.074));
  const y = lerp(frontY, backY, (1 - facing) / 2);
  // Faces are flatter in front than an oval.
  const x = Math.sign(across) * Math.abs(across) ** 0.92 * (halfWidth + lift);
  if (facing < 0) return [x, y + upwards, MIDDLE_Z - facing * (back + lift - MIDDLE_Z)];
  const relief = getRelief(x, y) * facing;
  const depth = facing ** 0.85 * (MIDDLE_Z - front + lift);
  return [x, y + upwards, MIDDLE_Z - depth - relief];
}

// A point of the skin, `around` radians from the middle of the face, in the row that is `frontY`
// high in front. `lift` metres above the skin, for hair.
export function getSkinPoint(around, frontY, lift = 0) {
  return getHeadPoint(around, frontY, lift, getFeatures);
}

// A point of a cloth wrapped round the head, which hides the features below it.
export function getWrappedPoint(around, height, lift) {
  return getHeadPoint(around, getRowAt(around, height), lift, getDrape);
}

// How far in front the skin is at (x, y) of the face.
export function getFaceZ(x, y) {
  const halfWidth = readTable(SKULL, y)[2];
  const share = clamp(Math.abs(x) / halfWidth, 0, 0.99) ** (1 / 0.92);
  const around = Math.asin(share);
  // Rows rise a little towards the sides.
  return getSkinPoint(around, y - (1 - Math.cos(around)) * 0.004)[2];
}

const mix = (tints, amount, colour) =>
  tints.map((value, i) => value * lerp(1, colour[i], clamp(amount, 0, 1)));

// The colour of the skin at a point, as shares of its plain colour: redder cheeks and nose,
// darker round the eyes and below the jaw, and the shadow of a shaved beard, from 0 to 1.
export function getSkinTint([x, y, z], stubble = 0) {
  const side = Math.abs(x);
  const isFront = z < -0.02 ? 1 : 0;
  let colour = [1, 1, 1];
  const jaw =
    clamp((1.585 - y) / 0.02, 0, 1) *
    clamp((y - 1.485) / 0.02, 0, 1) *
    clamp((0.025 - z) / 0.03, 0, 1) *
    (1 - 0.8 * bump(side, y, 0.04, 1.585, 0.02, 0.014));
  colour = mix(colour, stubble * jaw, [0.5, 0.53, 0.58]);
  colour = mix(colour, 0.9 * clamp((1.512 - y) / 0.03, 0, 1), [0.68, 0.63, 0.6]);
  if (!isFront) return colour;
  colour = mix(colour, bump(side, y, 0.043, 1.592, 0.018, 0.016), [1.07, 0.92, 0.88]);
  colour = mix(colour, bump(side, y, 0, 1.586, 0.012, 0.009), [1.05, 0.9, 0.86]);
  colour = mix(
    colour,
    0.9 * bump(side, y, EYE.x - 0.003, EYE.y - 0.001, 0.02, 0.012),
    [0.7, 0.64, 0.63]
  );
  colour = mix(colour, bump(side, y, 0.009, 1.575, 0.008, 0.0035), [0.72, 0.64, 0.62]);
  return colour;
}
