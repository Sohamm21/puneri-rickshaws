import { clamp, lerp } from '../../../shared/math.js';
import { loft } from '../../geometry.js';

const PATCH_LIFT = 0.012;

// Moves a point near either end inwards, so the nose and tail are rounded and lean back.
export function bendEnds({ front, rear, tailLean }, x, y, z) {
  const nose = clamp(1 - (z - front) / 0.55, 0, 1);
  const tail = clamp(1 - (rear - z) / 0.45, 0, 1);
  const across = (x / 0.75) ** 2;
  const noseShift = 0.2 * across + Math.max(0, y - 0.6) * 0.4;
  const tailShift = 0.11 * across + Math.max(0, y - 0.62) * tailLean;
  return z + nose * noseShift - tail * tailShift;
}

// Panel lying on the nose or tail, such as a lamp. Each row is [height, from, to], so its sides can
// slant. `lift` is how far it stands off the paint.
export function createSlantedPatch(
  shape,
  isFront,
  rows,
  { columns = 3, lift: height = PATCH_LIFT } = {}
) {
  const z = isFront ? shape.front : shape.rear;
  const lift = isFront ? -height : height;
  return loft(
    rows.map(([y, from, to]) => {
      const steps = Array.from({ length: columns + 1 }, (_, i) =>
        lerp(from, to, i / columns)
      );
      // Seen from outside, the nose and tail run in opposite directions.
      if (!isFront) steps.reverse();
      return steps.map((x) => [x, y, bendEnds(shape, x, y, z) + lift]);
    })
  );
}

// The same panel on the left and the right. Rows are [height, inner edge, outer edge].
export function createSlantedPair(shape, isFront, rows, options) {
  const mirrored = rows.map(([y, inner, outer]) => [y, -outer, -inner]);
  return [mirrored, rows].map((side) =>
    createSlantedPatch(shape, isFront, side, options)
  );
}

// Panel with straight sides, between two widths and two heights.
export function createPatch(shape, isFront, [fromX, toX], heights, options) {
  const rows = heights.map((y) => [y, fromX, toX]);
  return createSlantedPatch(shape, isFront, rows, options);
}

// The same panel on the left and the right.
export function createPatchPair(shape, isFront, [inner, outer], heights, options) {
  const rows = heights.map((y) => [y, inner, outer]);
  return createSlantedPair(shape, isFront, rows, options);
}
