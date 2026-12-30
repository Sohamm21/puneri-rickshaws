import { clamp, lerp } from '../../shared/math.js';

// Where the camera of preview.js stands, so that a vehicle fills the picture whatever shape that has. In metres and
// radians. The vehicle stands on y = 0 and the camera looks at it from -z.

const SIDES = [-1, 1];
// Free space around the vehicle, as a share of the picture.
const MARGIN = 1.1;
// How far above the middle of the vehicle the camera is.
const PITCH = 0.17;

// The corners of a box with a front, a back and a width.
const box = (halfWidth, front, back, top) =>
  SIDES.flatMap((side) =>
    [front, back].flatMap((z) => [0, top].map((y) => [side * halfWidth, y, z]))
  );
// What has to fit into the picture of each vehicle, and the height that it looks at.
const VEHICLES = {
  auto: {
    points: [
      ...box(0.63, -0.95, 1.33, 1.84),
      [0, 0.3, -1.2],
      ...SIDES.map((side) => [side * 0.8, 1.37, -0.86])
    ],
    aimY: 0.88
  },
  bike: {
    points: [
      ...box(0.1, -1.01, 0.94, 0.3),
      ...box(0.24, -0.05, 0.4, 1.66),
      ...SIDES.map((side) => [side * 0.42, 1.31, -0.4])
    ],
    aimY: 0.8
  }
};
// The back of an auto from close by: how much of the width of the picture the hood takes, and the heights that have to
// be in it. Pictures much wider than high, from `wideFrom` to `wideTo` times, only have room for the text.
const CLOSE = { width: 1.24, share: 0.68, z: 1.31, pitch: 0.06 };
const TEXT_AND_PLATE = { bottom: 0.34, top: 1.52 };
const TEXT = { bottom: 0.86, top: 1.46 };
const [wideFrom, wideTo] = [1.9, 2.9];

// How far away the camera has to be for all points to fit.
function getFitting({ points, aimY }, turn, slopes) {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const distances = points.map(([x, y, z]) => {
    const across = Math.abs(x * cos + z * sin);
    const back = z * cos - x * sin;
    const up = y - aimY;
    const depth = back * Math.cos(PITCH) - up * Math.sin(PITCH);
    const high = Math.abs(up * Math.cos(PITCH) + back * Math.sin(PITCH));
    return MARGIN * Math.max(across / slopes.across, high / slopes.up) - depth;
  });
  return Math.max(...distances);
}

// How straight the camera looks at the back when it is turned away from it by `angle`: 1 for quite straight, and 0 from
// where on the camera has to keep away from the long sides.
export function getAlignment(angle) {
  const away = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const share = Math.min(1, Math.max(0, 1 - away / 0.55));
  return share * share * (3 - 2 * share);
}

// The { distance, aimY, pitch } for a vehicle turned by `turn`. `fieldOfView` is the angle from the bottom of the picture
// to its top, `aspect` its width for each height, and `closeness` goes from 0 for the whole vehicle to 1 for what is
// written on the back of an auto.
export function getFraming(vehicle, turn, { fieldOfView, aspect, closeness = 0 }) {
  const up = Math.tan(fieldOfView / 2);
  const slopes = { up, across: up * aspect };
  const { aimY } = VEHICLES[vehicle];
  const distance = getFitting(VEHICLES[vehicle], turn, slopes);
  const wide = clamp((aspect - wideFrom) / (wideTo - wideFrom), 0, 1);
  const bottom = lerp(TEXT_AND_PLATE.bottom, TEXT.bottom, wide);
  const top = lerp(TEXT_AND_PLATE.top, TEXT.top, wide);
  const near =
    CLOSE.z +
    Math.max(CLOSE.width / CLOSE.share / slopes.across, (top - bottom) / up) / 2;
  return {
    distance: lerp(distance, Math.min(near, distance), closeness),
    aimY: lerp(aimY, (bottom + top) / 2, closeness),
    pitch: lerp(PITCH, CLOSE.pitch, closeness)
  };
}
