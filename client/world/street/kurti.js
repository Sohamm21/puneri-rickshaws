import * as THREE from 'three';
import { clamp, lerp } from '../../../shared/math.js';
import { getTorsoTint } from './bodyShape.js';
import { readTable, sculpt } from './roundedShape.js';

// The part of a kurti below the waist: a front and a back panel with slits at the sides.

const { smoothstep } = THREE.MathUtils;
const WAIST = 1.0;
const HEM = 0.68;
// [height, half width, half depth of the front, half depth of the back] on somebody who stands.
const SIZES = [
  [HEM, 0.205, 0.158, 0.162],
  [0.85, 0.192, 0.14, 0.148],
  [0.93, 0.179, 0.125, 0.136],
  [WAIST, 0.157, 0.108, 0.113]
];
// Columns from the middle of a panel, 0, to its edge at the slit, 1.
const COLUMNS = {
  near: {
    rows: [HEM, 0.77, 0.85, 0.93, WAIST],
    front: [0, 0.4, 0.6, 0.8, 1],
    back: [0, 0.33, 0.67, 1]
  },
  far: { rows: [HEM, 0.85, WAIST], front: [0, 0.4, 0.7, 1], back: [0, 0.6, 1] }
};
// How far round the edges of the panels are, in radians.
const EDGE = 1.53;
// The least that legs push the edge of a panel, so that all of it moves along with them.
const LEAST_PUSH = 0.25;

// On somebody who sits, the front panel follows the thighs: how far from the hip it folds, and how
// much of its length lies straight.
const LAP = {
  start: 0.11,
  straight: 0.72,
  gap: 0.013,
  topShare: 0.4,
  wrapped: 2,
  hang: 0.075,
  // How far back the slit starts, so that it stays closed at the hip.
  slit: 0.08
};
// The back panel drops to the seat within `drop` metres and lies crumpled on it.
const SEAT = { from: 0.93, drop: 0.08, straight: 0.5, halfWidth: 0.145, gap: 0.012 };

// Where a point of a panel is on somebody who stands. `side` is 1 in front and -1 at the back.
function getStandingPoint(column, y, side) {
  const [, halfWidth, front, back] = readTable(SIZES, y);
  const angle = column * EDGE;
  return [
    Math.sin(angle) * halfWidth,
    y,
    -side * Math.cos(angle) * (side > 0 ? front : back)
  ];
}

// The opposite: how far a point is from the middle of its panel, from -1 to 1.
function getColumn({ x, y, z }) {
  const [, halfWidth, front, back] = readTable(SIZES, y);
  return Math.atan2(x / halfWidth, Math.abs(z) / (z < 0 ? front : back)) / EDGE;
}

// Adds both panels. `move` is how legs push loose cloth, as in personModel.js.
export function addKurtiPanels({ add, isDetailed }, colour, move) {
  const { rows, ...columns } = COLUMNS[isDetailed ? 'near' : 'far'];
  for (const side of [1, -1]) {
    const half = columns[side > 0 ? 'front' : 'back'];
    // From the left edge to the right one, seen from outside.
    const across = [
      ...half
        .slice(1)
        .reverse()
        .map((column) => -column),
      ...half
    ];
    const panel = sculpt(
      rows.map((y) => across.map((column) => getStandingPoint(side * column, y, side))),
      { isClosed: false, getTint: getTorsoTint }
    );
    add(colour, panel, (...point) => {
      const { limb, push } = move(...point);
      return { limb, push: -side * Math.max(LEAST_PUSH, Math.abs(push)) };
    });
  }
}

// Lays the panels of somebody who sits over their lap and on the seat behind them. `thighs` has
// the `hip` and `knee` on the right, `toSeat` moves a point along with the leaning body,
// `seatHeight` is the top of the seat, and the cloth between the legs does not reach further
// forward than `nearest`, where the back of the person in front is. Returns a function that moves
// one point, unless it is above the fold.
export function createLap({
  thighs: { hip, knee },
  toSeat,
  seatHeight,
  nearest = -Infinity
}) {
  const length = hip.distanceTo(knee);
  const centre = new THREE.Vector3();

  // Flat between the thighs, then round the outside of one and hanging down a little.
  function layOverThigh(point, column) {
    const along = (LAP.start + (WAIST - point.y) * LAP.straight) / length;
    centre.lerpVectors(hip, knee, along);
    const halfWidth = 0.078 - 0.022 * along + LAP.gap;
    const halfHeight = 0.098 - 0.043 * along + LAP.gap;
    const outward = Math.abs(column);
    const side = Math.sign(column);
    if (outward < LAP.topShare) {
      const share = outward / LAP.topShare;
      const sag = 0.1 * centre.x * (1 - share);
      point.set(side * centre.x * share, centre.y + halfHeight - sag, centre.z);
    } else {
      const aside = (outward - LAP.topShare) / (1 - LAP.topShare);
      const angle = aside * LAP.wrapped;
      const slit = LAP.slit * aside * (1 - (WAIST - point.y) / (WAIST - HEM));
      const round = Math.min(angle, Math.PI / 2);
      point.set(
        side * (centre.x + Math.sin(round) * halfWidth),
        centre.y + Math.cos(round) * halfHeight - (angle - round) * LAP.hang,
        centre.z + slit
      );
    }
    if (outward <= LAP.topShare) point.z = Math.max(point.z, nearest);
  }

  function layOnSeat(point) {
    const drop = SEAT.from - point.y;
    const [x, , z] = getStandingPoint(getColumn(point), SEAT.from, -1);
    point.copy(toSeat(point.set(x, SEAT.from, z)));
    const overEdge = Math.max(0, Math.abs(x) - SEAT.halfWidth);
    const rest = seatHeight + SEAT.gap - overEdge * 1.2;
    point.y = lerp(point.y, rest, smoothstep(drop, 0, SEAT.drop));
    point.z += drop * SEAT.straight;
  }

  return function place(point) {
    const isFront = point.z < 0;
    if (point.y >= (isFront ? WAIST : SEAT.from) - 0.001) return false;
    if (isFront) layOverThigh(point, clamp(getColumn(point), -1, 1));
    else layOnSeat(point);
    return true;
  };
}
