import { clamp, lerp } from '../../../shared/math.js';

// One seamless skin round shapes that are described by how far a point is from them. Where such
// shapes meet they flow into each other, without the creases of shapes that are only put together.

const SETTLE_STEPS = 2;
const SLOPE_STEP = 0.0004;
// How much of a distance can be trusted, because those to ovals are only estimates.
const SAFE_SHARE = 0.6;
const CORNERS = Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1]);
// Pairs of corners that are one step apart.
const EDGES = CORNERS.flatMap((_, from) =>
  [1, 2, 4].filter((bit) => !(from & bit)).map((bit) => [from, from | bit])
);

// How far (x, y, z) is from a round bone between two [x, y, z, radius] points, less than 0 inside.
export function getBoneDistance([x, y, z], from, to) {
  const [alongX, alongY, alongZ] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const [outX, outY, outZ] = [x - from[0], y - from[1], z - from[2]];
  const lengthSquared = alongX ** 2 + alongY ** 2 + alongZ ** 2;
  const share = clamp(
    (outX * alongX + outY * alongY + outZ * alongZ) / lengthSquared,
    0,
    1
  );
  // Math.hypot is many times slower, and this runs a million times.
  const distance = Math.sqrt(
    (outX - alongX * share) ** 2 +
      (outY - alongY * share) ** 2 +
      (outZ - alongZ * share) ** 2
  );
  return distance - lerp(from[3], to[3], share);
}

// Joins two distances, rounding the corner between them by about `softness` metres.
export function blendDistances(first, second, softness) {
  const overlap = Math.max(0, softness - Math.abs(first - second)) / softness;
  return Math.min(first, second) - (overlap ** 2 * softness) / 4;
}

// The way out of the skin at `point`, as a direction of length 1.
export function getOutward(getDistance, point) {
  const slope = [0, 1, 2].map((axis) => {
    const [ahead, behind] = [[...point], [...point]];
    ahead[axis] += SLOPE_STEP;
    behind[axis] -= SLOPE_STEP;
    return getDistance(ahead) - getDistance(behind);
  });
  const length = Math.hypot(...slope) || 1;
  return slope.map((value) => value / length);
}

// Moves a point near the skin onto it.
export function settleOnSkin(getDistance, point) {
  let settled = point;
  const outward = getOutward(getDistance, point);
  for (let i = 0; i < SETTLE_STEPS; i++) {
    const distance = getDistance(settled);
    settled = settled.map((value, axis) => value - outward[axis] * distance);
  }
  return settled;
}

// Covers a shape in skin, with a point in every `cell` metres of the box from `min` to `max` that
// it goes through. Where the shape leaves the box the skin stays open. Returns its `points` and
// the `triangles` between them, which face outwards if x, y and z are right-handed.
export function growSkin(getDistance, { min, max, cell }) {
  const counts = min.map((low, axis) => Math.ceil((max[axis] - low) / cell) + 1);
  const steps = [1, counts[0], counts[0] * counts[1]];
  const distances = new Float32Array(counts[0] * counts[1] * counts[2]);
  const getIndex = (place) =>
    place[0] * steps[0] + place[1] * steps[1] + place[2] * steps[2];

  // Calls `visit` with every place of the grid that has `margin` more after it.
  function forEachPlace(margin, visit) {
    for (let z = 0; z < counts[2] - margin; z++) {
      for (let y = 0; y < counts[1] - margin; y++) {
        for (let x = 0; x < counts[0] - margin; x++) visit([x, y, z]);
      }
    }
  }

  // Far from the skin the next few places are on the same side of it, so they need no look.
  let known = 0;
  let distance = 0;
  forEachPlace(0, (place) => {
    if (place[0] === 0 || known === 0) {
      distance = getDistance(place.map((value, axis) => min[axis] + value * cell));
      known = Math.floor((Math.abs(distance) * SAFE_SHARE) / cell);
    } else {
      known--;
    }
    distances[getIndex(place)] = distance;
  });

  const points = [];
  const pointByCell = new Map();
  forEachPlace(1, (place) => {
    const here = getIndex(place);
    const values = CORNERS.map(
      ([x, y, z]) => distances[here + x * steps[0] + y * steps[1] + z * steps[2]]
    );
    const crossings = EDGES.filter(([a, b]) => values[a] < 0 !== values[b] < 0);
    if (crossings.length === 0) return;
    const middle = [0, 1, 2].map((axis) => {
      const sum = crossings.reduce((total, [a, b]) => {
        const share = values[a] / (values[a] - values[b]);
        return total + lerp(CORNERS[a][axis], CORNERS[b][axis], share);
      }, 0);
      return min[axis] + (place[axis] + sum / crossings.length) * cell;
    });
    pointByCell.set(here, points.length);
    points.push(settleOnSkin(getDistance, middle));
  });

  // Every step of the grid that goes through the skin is in the middle of four cells.
  const triangles = [];
  forEachPlace(1, (place) => {
    const here = getIndex(place);
    for (let axis = 0; axis < 3; axis++) {
      const [next, last] = [(axis + 1) % 3, (axis + 2) % 3];
      const isInside = distances[here] < 0;
      if (isInside === distances[here + steps[axis]] < 0) continue;
      if (place[next] === 0 || place[last] === 0) continue;
      const [a, b, c, d] = [
        here - steps[next] - steps[last],
        here - steps[last],
        here,
        here - steps[next]
      ].map((cellIndex) => pointByCell.get(cellIndex));
      if (isInside) triangles.push(a, b, c, a, c, d);
      else triangles.push(a, c, b, a, d, c);
    }
  });
  return { points, triangles };
}
