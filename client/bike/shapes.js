import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { arch, loft } from '../geometry.js';
import { sculptAlong } from '../world/street/roundedShape.js';

// Shapes that the parts of the bike are made of. A surface is a function that gives the [x, y, z]
// point for a share across from -1 (left) to 1 (right), and a share along from 0 to 1.

export const SIDES = [-1, 1];
const STEP = 0.004;

// A smooth curve through the rows of a table, as a function of a share from 0 to 1.
function smoothRows(rows) {
  const last = rows.length - 1;
  return (share) => {
    const place = Math.min(Math.max(share, 0), 1) * last;
    const i = Math.min(Math.floor(place), last - 1);
    const t = place - i;
    const [before, from, to, after] = [i - 1, i, i + 1, i + 2].map(
      (row) => rows[Math.min(Math.max(row, 0), last)]
    );
    return from.map((value, column) => {
      const slopeIn = (to[column] - before[column]) / 2;
      const slopeOut = (after[column] - value) / 2;
      const rise = to[column] - value;
      return (
        value +
        t * (slopeIn + t * (3 * rise - 2 * slopeIn - slopeOut)) +
        t ** 3 * (slopeIn + slopeOut - 2 * rise)
      );
    });
  };
}

// A point of a rounded arch, from the left foot over the top to the right one.
function getArchPoint(across, roundness) {
  const angle = (across * Math.PI) / 2;
  const [side, up] = [Math.sin(angle), Math.cos(angle)];
  return [Math.sign(side) * Math.abs(side) ** roundness, Math.max(0, up) ** roundness];
}

// Bodywork along the bike, through slices of [z, half width, bottom, top].
export function createHull(slices, roundness) {
  const sliceAt = smoothRows(slices);
  return (across, along) => {
    const [z, halfWidth, bottom, top] = sliceAt(along);
    const [side, up] = getArchPoint(across, roundness);
    return [side * halfWidth, bottom + up * (top - bottom), z];
  };
}

// Bodywork round the front, through levels of [height, half width, z at the sides, z in the middle].
export function createNose(levels, roundness) {
  const levelAt = smoothRows(levels);
  return (across, along) => {
    const [y, halfWidth, sideZ, middleZ] = levelAt(along);
    const [side, out] = getArchPoint(across, roundness);
    return [side * halfWidth, y, sideZ + out * (middleZ - sideZ)];
  };
}

// Moves a point of a surface `lift` metres out of it.
export function liftOff(surface, across, along, lift) {
  const point = new THREE.Vector3(...surface(across, along));
  if (lift === 0) return point.toArray();
  const get = (u, v) =>
    new THREE.Vector3(
      ...surface(THREE.MathUtils.clamp(u, -1, 1), THREE.MathUtils.clamp(v, 0, 1))
    );
  const alongAcross = get(across + STEP, along).sub(get(across - STEP, along));
  const alongLength = get(across, along + STEP).sub(get(across, along - STEP));
  const outward = alongAcross.cross(alongLength).normalize();
  const middle = get(-1, along).add(get(1, along)).multiplyScalar(0.5);
  if (outward.dot(point.clone().sub(middle)) < 0) outward.negate();
  return point.addScaledVector(outward, lift).toArray();
}

// Part of a surface between two shares `across` and two `along`, with `steps` in both directions.
// `lift` lets it lie on top of the rest, and `taper` gives its share of the width at each share along.
export function createPatch(
  surface,
  { across = [-1, 1], along = [0, 1], steps = [16, 10], lift = 0, taper = () => 1 } = {}
) {
  const between = ([from, to], share) => from + (to - from) * share;
  return loft(
    Array.from({ length: steps[1] + 1 }, (_, row) =>
      Array.from({ length: steps[0] + 1 }, (_, column) =>
        liftOff(
          surface,
          between(across, column / steps[0]) * taper(row / steps[1]),
          between(along, row / steps[1]),
          lift
        )
      )
    )
  );
}

// Round pipe through [x, y, z] or [x, y, z, radius] points.
export function createPipe(points, radius, { sides = 8, steps = 3 } = {}) {
  const pointAt = smoothRows(points.map((point) => [...point, radius].slice(0, 4)));
  const count = points.length === 2 ? 1 : (points.length - 1) * steps;
  const path = Array.from({ length: count + 1 }, (_, i) => pointAt(i / count));
  const [from, to] = [path[0], path[count]];
  const isAcross = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]) + 0.02;
  return sculptAlong(path, { sides, across: isAcross ? [0, 0.3, 1] : [1, 0, 0.05] });
}

// Turns an outline of [distance from the axle, x] points round an axle along x.
export function spin(outline, segments) {
  return new THREE.LatheGeometry(
    outline.map(([radius, x]) => new THREE.Vector2(radius, -x)),
    segments
  ).rotateZ(Math.PI / 2);
}

// Solid round piece along x, from `left` to `right`. Only one with a `bevel` has soft edges.
export function createDrum(radius, left, right, segments = 14, bevel = 0) {
  if (bevel === 0) {
    return new THREE.CylinderGeometry(radius, radius, right - left, segments)
      .rotateZ(Math.PI / 2)
      .translate((left + right) / 2, 0, 0);
  }
  return spin(
    [
      [0, left],
      [radius - bevel, left],
      [radius, left + bevel],
      [radius, right - bevel],
      [radius - bevel, right],
      [0, right]
    ],
    segments
  );
}

// Box with slightly rounded edges.
export function createBlock(width, height, depth, x, y, z) {
  const radius = Math.min(width, height, depth) * 0.2;
  return new RoundedBoxGeometry(width, height, depth, 1, radius).translate(x, y, z);
}

// Strip bent over a wheel round x = 0, y = 0, z = 0. The angles go from the front over the top, and its sides
// reach `depth` metres down.
export function createMudguard({
  radius,
  halfWidth,
  from,
  to,
  steps = 12,
  depth = 0.035
}) {
  const profile = arch(0.6, 8);
  return loft(
    Array.from({ length: steps + 1 }, (_, i) => {
      const angle = from + ((to - from) * i) / steps;
      return profile.map(([across, out]) => {
        const distance = radius + 0.015 - (1 - out) * depth;
        return [
          across * halfWidth,
          Math.sin(angle) * distance,
          -Math.cos(angle) * distance
        ];
      });
    })
  );
}
