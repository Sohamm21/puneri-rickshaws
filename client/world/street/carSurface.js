import * as THREE from 'three';
import { clamp, lerp } from '../../../shared/math.js';

// How square the corners of a car are seen from above: 2 would be round.
const SQUARENESS = 2.5;
const QUARTER = Math.PI / 2;
// How far to look to either side for the slope of the surface.
const NUDGE = 0.002;
// Into how many pieces a corner is divided to measure it.
const RULER_STEPS = 160;

// Slope at every value of a list, chosen so that a curve through them never overshoots.
function findSlopes(values) {
  const steps = values.slice(1).map((value, i) => value - values[i]);
  return values.map((_, i) => {
    const before = steps[i - 1] ?? steps[0];
    const after = steps[i] ?? steps.at(-1);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
}

// Smooth curve through a list of values, read at 0 for the first and 1 for the second.
function createCurve(values) {
  const slopes = findSlopes(values);
  return (at) => {
    const i = clamp(Math.floor(at), 0, values.length - 2);
    const t = at - i;
    const rest = 1 - t;
    return (
      values[i] * (1 + 2 * t) * rest ** 2 +
      values[i + 1] * t ** 2 * (3 - 2 * t) +
      slopes[i] * t * rest ** 2 -
      slopes[i + 1] * t ** 2 * rest
    );
  };
}

// Share of a corner's size reached at an angle, for a corner that is squarer than a circle.
const spread = (value) => Math.sign(value) * Math.abs(value) ** (2 / SQUARENESS);
const unspread = (value) => clamp(value, 0, 1) ** (SQUARENESS / 2);

// The smooth outside of a car, stacked up from outlines seen from above, as `outlines` in
// carShapes.js. carRelief.js adds its edges and steps.
//
// A place on it is a column and a height. Columns run round the car: 0 is the middle of the nose, 1
// the end of its corner, 2 the start of the rear corner and 3 the middle of the tail. They are
// negative on the left.
export function createCarSurface({ outlines, axles, wheelRadius, sill, archTop }) {
  const curves = [0, 1, 2, 3, 4, 5].map((i) =>
    createCurve(outlines.map((row) => row[i]))
  );
  const rings = new Map();
  const rowsByHeight = new Map();
  const lastRow = outlines.length - 1;
  const archRadius = wheelRadius + 0.05;

  // Outline at a row, which can be between two of the list.
  function getRing(row) {
    if (!rings.has(row)) {
      const [y, front, rear, halfWidth, frontCorner, rearCorner] = curves.map((curve) =>
        curve(row)
      );
      rings.set(row, { y, front, rear, halfWidth, frontCorner, rearCorner });
    }
    return rings.get(row);
  }

  // The row at a height.
  function findRow(y) {
    if (!rowsByHeight.has(y)) {
      let low = 0;
      let high = lastRow;
      for (let i = 0; i < 18; i++) {
        const middle = (low + high) / 2;
        if (curves[0](middle) < y) low = middle;
        else high = middle;
      }
      rowsByHeight.set(y, (low + high) / 2);
    }
    return rowsByHeight.get(y);
  }

  // The point [x, y, z] at a column and row.
  function getPointInRow(column, row) {
    if (column > 3) return mirror(getPointInRow(6 - column, row));
    if (column < -1) return mirror(getPointInRow(-column, row));
    const { y, front, rear, halfWidth, frontCorner, rearCorner } = getRing(row);
    if (column <= 1) {
      const angle = column * QUARTER;
      const across = halfWidth * spread(Math.sin(angle));
      return [across, y, front + frontCorner * (1 - spread(Math.cos(angle)))];
    }
    if (column < 2) {
      return [halfWidth, y, lerp(front + frontCorner, rear - rearCorner, column - 1)];
    }
    const angle = (3 - column) * QUARTER;
    const across = halfWidth * spread(Math.sin(angle));
    return [across, y, rear - rearCorner * (1 - spread(Math.cos(angle)))];
  }

  const getPoint = (column, y) => getPointInRow(column, findRow(y));

  // Direction [x, y, z] straight out of the surface.
  function getNormalInRow(column, row) {
    const read = (toSide, up) =>
      new THREE.Vector3(...getPointInRow(column + toSide, clamp(row + up, 0, lastRow)));
    const along = read(NUDGE, 0).sub(read(-NUDGE, 0));
    const upwards = read(0, NUDGE * 5).sub(read(0, -NUDGE * 5));
    const normal = upwards.cross(along).normalize();
    // The roof ends in a point, where all directions along it are the same.
    return normal.lengthSq() > 0.5 ? normal.toArray() : [0, 1, 0];
  }

  // The column at a distance `z` along the right side, for a height.
  function findColumn(z, y) {
    const { front, rear, frontCorner, rearCorner } = getRing(findRow(y));
    const start = front + frontCorner;
    const end = rear - rearCorner;
    if (z < start) return Math.acos(unspread((start - z) / frontCorner)) / QUARTER;
    if (z > end) return 3 - Math.acos(unspread((z - end) / rearCorner)) / QUARTER;
    return 1 + (z - start) / (end - start);
  }

  // Lowest edge of the bodywork at `z`, which rises over each wheel.
  function getEdge(z) {
    const axle = axles.find((at) => Math.abs(z - at) <= archRadius);
    if (axle === undefined) return sill;
    return wheelRadius + Math.sqrt(archRadius ** 2 - (z - axle) ** 2);
  }

  // The column of a place `x` metres right of the middle of the nose, or of the tail if it `isRear`.
  function findEndColumn(x, y, isRear = false) {
    const { halfWidth } = getRing(findRow(y));
    const column = Math.asin(unspread(x / halfWidth)) / QUARTER;
    return isRear ? 3 - column : column;
  }

  // Turns metres round the corner of the nose or tail, counted from its middle, into a column. They are measured at
  // the height `y`, and used at every other one too, so that lamps lean along with the bodywork.
  function createCornerRuler(y, isRear) {
    const row = findRow(y);
    const getAt = (t) => getPointInRow(isRear ? 3 - t : t, row);
    const lengths = [0];
    let last = getAt(0);
    for (let i = 1; i <= RULER_STEPS; i++) {
      const next = getAt(i / RULER_STEPS);
      lengths.push(lengths.at(-1) + Math.hypot(next[0] - last[0], next[2] - last[2]));
      last = next;
    }
    const { front, rear, frontCorner, rearCorner } = getRing(row);
    const sideLength = rear - rearCorner - front - frontCorner;
    return (metres) => {
      const next = lengths.findIndex((length) => length > metres);
      let t = 1 + (metres - lengths.at(-1)) / sideLength;
      if (next > 0) {
        const share = (metres - lengths[next - 1]) / (lengths[next] - lengths[next - 1]);
        t = (next - 1 + share) / RULER_STEPS;
      }
      return isRear ? 3 - t : t;
    };
  }

  return {
    axles,
    archRadius,
    archTop,
    lastRow,
    sill,
    wheelRadius,
    getPoint,
    getRing,
    findRow,
    findColumn,
    findEndColumn,
    createCornerRuler,
    getNormalInRow,
    getPointInRow,
    getEdge
  };
}

const mirror = ([x, y, z]) => [-x, y, z];
