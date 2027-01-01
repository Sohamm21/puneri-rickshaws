import * as THREE from 'three';
import { clamp } from '../../../shared/math.js';

// People for a camera from close by are sculpted as fields: functions that say how far a place is from the surface, below
// zero inside. Fields melt into each other softly, which is how shoulders, cheeks and fingers get their shape.

// How much coarser people are for a first look.
const DRAFT = 1.7;

// Both together, melted over `soft` metres.
export function join(one, other, soft) {
  const share = clamp(0.5 + (0.5 * (other - one)) / soft, 0, 1);
  return other + (one - other) * share - soft * share * (1 - share);
}

// `one` without `other`, with a soft edge.
export const cut = (one, other, soft) => -join(-one, other, soft);

// Only what is inside of both.
export const keep = (one, other, soft) => -join(-one, -other, soft);

// 1 at the middle of a line or a spot, and nothing beside it.
export const bump = (away, width) => Math.exp(-((away / width) ** 2));

// How far x, y, z is from an oval with these three radii.
export function oval(x, y, z, a, b, c) {
  const near = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
  if (near < 1e-6) return -Math.min(a, b, c);
  const steep = Math.sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2);
  return (near * (near - 1)) / steep;
}

// How far along the way from `from` to `to` the closest point to x, y, z is, from 0 to 1.
export function getShareAlong(x, y, z, from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const along = (x - from[0]) * dx + (y - from[1]) * dy + (z - from[2]) * dz;
  return clamp(along / (dx * dx + dy * dy + dz * dz), 0, 1);
}

// How far x, y, z is from a round limb from `from` to `to`, as [x, y, z], that gets from one radius to the other.
export function limb(x, y, z, from, to, fromRadius, toRadius) {
  const share = getShareAlong(x, y, z, from, to);
  const px = x - from[0] - (to[0] - from[0]) * share;
  const py = y - from[1] - (to[1] - from[1]) * share;
  const pz = z - from[2] - (to[2] - from[2]) * share;
  return (
    Math.sqrt(px * px + py * py + pz * pz) - fromRadius - (toRadius - fromRadius) * share
  );
}

function hash(x, y, z) {
  let value =
    Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  value = Math.imul(value ^ (value >>> 13), 1103515245);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}
const ease = (share) => share * share * (3 - 2 * share);
const mix = (one, other, share) => one + (other - one) * share;

// Soft noise from -1 to 1 whose bumps are about 1 metre wide: multiply the place to make them finer.
export function noise(x, y, z) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  const u = ease(x - i);
  const v = ease(y - j);
  const w = ease(z - k);
  const row = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  const near = mix(row(0, 0), row(1, 0), v);
  return mix(near, mix(row(0, 1), row(1, 1), v), w) * 2 - 1;
}

const BLOCK = 8;
// How much faster than the distance a field may change.
const STEEPEST = 1.6;

// Reads a field at the corners of a grid, but only close to its surface.
function sample(field, { from, to }, step) {
  const counts = from.map(
    (start, i) => Math.ceil((to[i] - start) / step / BLOCK) * BLOCK + 1
  );
  const [across, up, deep] = counts;
  const values = new Float32Array(across * up * deep).fill(NaN);
  const at = (i, j, k) => (k * up + j) * across + i;
  const read = (i, j, k) =>
    field(from[0] + i * step, from[1] + j * step, from[2] + k * step);
  const reach = ((BLOCK * Math.sqrt(3)) / 2) * step * STEEPEST;
  const blocks = [];
  for (let k = 0; k < deep - 1; k += BLOCK)
    for (let j = 0; j < up - 1; j += BLOCK)
      for (let i = 0; i < across - 1; i += BLOCK) {
        const half = BLOCK / 2;
        if (Math.abs(read(i + half, j + half, k + half)) > reach) continue;
        blocks.push([i, j, k]);
        for (let c = 0; c <= BLOCK; c++)
          for (let b = 0; b <= BLOCK; b++)
            for (let a = 0; a <= BLOCK; a++) {
              const index = at(i + a, j + b, k + c);
              if (Number.isNaN(values[index])) values[index] = read(i + a, j + b, k + c);
            }
      }
  return { values, blocks, at, strides: [1, across, across * up] };
}

const CORNERS = Array.from({ length: 8 }, (_, c) => [c & 1, (c >> 1) & 1, c >> 2]);

// Gives the points their exact place, the way they face, and their colour.
function finish(field, places, triangles, step, paint) {
  const count = places.length / 3;
  const position = new Float32Array(places);
  const normal = new Float32Array(count * 3);
  const colour = new Float32Array(count * 3);
  const h = step * 0.5;
  const getSlope = (x, y, z) => {
    const slope = [
      field(x + h, y, z) - field(x - h, y, z),
      field(x, y + h, z) - field(x, y - h, z),
      field(x, y, z + h) - field(x, y, z - h)
    ];
    const steep = Math.hypot(...slope) || 1;
    return { facing: slope.map((value) => value / steep), steep: steep / (2 * h) };
  };
  for (let i = 0; i < count; i++) {
    let [x, y, z] = position.subarray(i * 3, i * 3 + 3);
    const before = getSlope(x, y, z);
    const away = clamp(field(x, y, z) / before.steep, -step, step);
    x -= before.facing[0] * away;
    y -= before.facing[1] * away;
    z -= before.facing[2] * away;
    const { facing } = getSlope(x, y, z);
    // Folds and corners get less light.
    let hidden = 0;
    for (const [reach, share] of [
      [0.004, 0.45],
      [0.012, 0.4],
      [0.03, 0.3]
    ]) {
      const room = field(
        x + facing[0] * reach,
        y + facing[1] * reach,
        z + facing[2] * reach
      );
      hidden += share * clamp(1 - room / reach, 0, 1);
    }
    position.set([x, y, z], i * 3);
    normal.set(facing, i * 3);
    const { r, g, b } = paint(x, y, z, clamp(1 - hidden, 0, 1), facing);
    colour.set([r, g, b], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geometry.setIndex(triangles);
  return geometry;
}

// The surface of a `field` within `bounds` { from, to }, in pieces of about `step` metres. `paint` returns the colour
// { r, g, b } at a place, in linear light. It also gets how open the place is to the light, from 0 to 1, and its normal.
export function carve(field, bounds, fine, paint) {
  // A first look has to be quick, and the film itself fine.
  const step = fine * (globalThis.isFilmDraft ? DRAFT : 1);
  const { from } = bounds;
  const { values, blocks, at, strides } = sample(field, bounds, step);
  const numbers = new Map();
  const places = [];
  const triangles = [];
  const offsets = CORNERS.map(([a, b, c]) => at(a, b, c));

  // One point in each cell that the surface goes through, in the middle of where it cuts the edges.
  function addPoint(i, j, k) {
    const index = at(i, j, k);
    const inside = offsets.map((offset) => values[index + offset]);
    const below = inside.filter((value) => value < 0).length;
    if (below === 0 || below === 8 || inside.some(Number.isNaN)) return;
    const sum = [0, 0, 0];
    let count = 0;
    for (let c = 0; c < 8; c++)
      for (let axis = 0; axis < 3; axis++) {
        const bit = 1 << axis;
        if (c & bit || inside[c] < 0 === inside[c | bit] < 0) continue;
        const share = inside[c] / (inside[c] - inside[c | bit]);
        count++;
        for (let n = 0; n < 3; n++) sum[n] += CORNERS[c][n] + (n === axis ? share : 0);
      }
    numbers.set(index, places.length / 3);
    for (const [n, cell] of [i, j, k].entries())
      places.push(from[n] + (cell + sum[n] / count) * step);
  }
  for (const [i, j, k] of blocks)
    for (let c = 0; c < BLOCK; c++)
      for (let b = 0; b < BLOCK; b++)
        for (let a = 0; a < BLOCK; a++) addPoint(i + a, j + b, k + c);

  // Four cells round each edge that goes through the surface make two triangles.
  for (const index of numbers.keys())
    for (let axis = 0; axis < 3; axis++) {
      const [one, other] = [values[index], values[index + strides[axis]]];
      if (one < 0 === other < 0) continue;
      const [s, t] = [strides[(axis + 1) % 3], strides[(axis + 2) % 3]];
      const ring = [index, index - s, index - s - t, index - t].map((cell) =>
        numbers.get(cell)
      );
      if (ring.includes(undefined)) continue;
      const [a, b, c, d] = one < 0 ? ring : ring.toReversed();
      triangles.push(a, b, c, a, c, d);
    }
  return finish(field, places, triangles, step, paint);
}
