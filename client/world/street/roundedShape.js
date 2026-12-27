import * as THREE from 'three';
import { clamp, lerp } from '../../../shared/math.js';

const MIN_SEGMENTS = 4;

// Smooth surface through rows of [x, y, z] points, from bottom to top. A closed one joins the last
// point of each row to the first without a seam. `getTint` gives the colour of a point as
// [red, green, blue] shares of the colour of its part.
export function sculpt(rows, { isClosed = true, getTint } = {}) {
  const columns = rows[0].length;
  const index = [];
  const steps = isClosed ? columns : columns - 1;
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < steps; c++) {
      const next = (c + 1) % columns;
      const here = r * columns;
      const above = here + columns;
      index.push(here + c, above + c, here + next);
      index.push(above + c, above + next, here + next);
    }
  }
  const points = rows.flat();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  if (getTint) tint(geometry, getTint);
  return geometry;
}

// Colours a shape from point to point, as in `sculpt`.
export function tint(geometry, getTint) {
  const { position } = geometry.attributes;
  const tints = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    tints.set(getTint(position.getX(i), position.getY(i), position.getZ(i)), i * 3);
  }
  return geometry.setAttribute('tint', new THREE.BufferAttribute(tints, 3));
}

// One oval ring of points, starting on the right and going round by the back.
function createRing([x, y, z, halfWidth, halfDepth], count) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return [x + Math.cos(angle) * halfWidth, y, z + Math.sin(angle) * halfDepth];
  });
}

// Returns a function that makes smooth shapes through oval rings of
// [x, y, z, halfWidth, halfDepth], from bottom to top. Lower detail gives them fewer sides.
export function createRounded(detail) {
  return function rounded(rings, segments = 8, minSegments = MIN_SEGMENTS, getTint) {
    const count = Math.max(minSegments, Math.round(segments * detail));
    return sculpt(
      rings.map((ring) => createRing(ring, count)),
      { getTint }
    );
  };
}

// The numbers of a table of rows at `height`, blended between the two rows around it. Heights are
// the numbers at `key` and go up.
export function readTable(table, height, key = 0) {
  const last = table.length - 1;
  let i = 0;
  while (i < last - 1 && table[i + 1][key] < height) i++;
  const [below, above] = [table[i], table[i + 1]];
  const share = clamp((height - below[key]) / (above[key] - below[key]), 0, 1);
  return below.map((value, column) => lerp(value, above[column], share));
}

// Round shape along a path of [x, y, z, radius] points, such as a finger or a strap. `flatness`
// makes it thinner across `across`, which is any direction that the path never takes.
export function sculptAlong(path, { sides = 5, across = [1, 0, 0], flatness = 1 } = {}) {
  const points = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const reference = new THREE.Vector3(...across);
  const rows = path.map(([, , , radius], i) => {
    const forward = points[Math.min(i + 1, points.length - 1)]
      .clone()
      .sub(points[Math.max(i - 1, 0)])
      .normalize();
    const side = reference
      .clone()
      .addScaledVector(forward, -reference.dot(forward))
      .normalize();
    const outward = side.clone().cross(forward);
    return Array.from({ length: sides }, (_, corner) => {
      const angle = (corner / sides) * Math.PI * 2;
      return points[i]
        .clone()
        .addScaledVector(side, Math.cos(angle) * radius)
        .addScaledVector(outward, Math.sin(angle) * radius * flatness)
        .toArray();
    });
  });
  return sculpt(rows);
}
