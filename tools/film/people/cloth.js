import * as THREE from 'three';
import { easeBetween, lerp } from '../../../shared/math.js';
import { bump, cut, limb, noise } from './field.js';

// Smoother than straight lines from row to row, but never beyond them.
const blend = (from, to, value) =>
  0.5 * easeBetween(from, to, value) +
  0.5 * Math.min(1, Math.max(0, (value - from) / (to - from)));

// How far a place is from a body that is given as rows [height, half width, reach to the front, reach to the back], from the
// lowest up. `f` is towards the front, and `corners` above 2 makes it boxier than an oval.
export function getRowsDistance(x, y, f, rows, corners = 2.25) {
  let next = rows.findIndex(([height]) => height > y);
  if (next < 0) next = rows.length - 1;
  next = Math.max(1, next);
  const [from, to] = [rows[next - 1], rows[next]];
  const share = blend(from[0], to[0], y);
  const width = lerp(from[1], to[1], share);
  const reach = f > 0 ? 2 : 3;
  const depth = lerp(from[reach], to[reach], share);
  const near =
    (Math.abs(x / width) ** corners + Math.abs(f / depth) ** corners) ** (1 / corners);
  const across = Math.hypot(x, f);
  const side = near < 1e-4 ? -Math.min(width, depth) : across - across / near;
  const above = Math.max(rows[0][0] - y, y - rows.at(-1)[0]);
  return above > 0 && side > 0 ? Math.hypot(side, above) : Math.max(side, above);
}

// How far a place is from a short sleeve round an arm, open at its end. `share` is how much of the upper arm it covers, and
// `loose` how far it stands off.
export function getSleeve(x, y, z, { shoulder, elbow }, { share, loose, side }) {
  const end = shoulder.map((value, i) => lerp(value, elbow[i], share));
  const way = end.map((value, i) => value - shoulder[i]);
  const length = Math.hypot(...way);
  const beyond =
    ((x - end[0]) * way[0] + (y - end[1]) * way[1] + (z - end[2]) * way[2]) / length;
  const around = Math.atan2(y - end[1], z - end[2]);
  const creases =
    0.0026 *
    easeBetween(-0.012, -0.05, beyond) *
    noise(beyond * 42, around * 1.4, side * 5);
  const radius = 0.05 + loose;
  let d = limb(x, y, z, shoulder, end, radius, radius - 0.003) + creases;
  // The seam at the end.
  d += 0.0012 * bump(beyond + 0.016, 0.0018);
  // Cut off, and hollow at the end.
  d = cut(d, -beyond, 0.003);
  const inside = limb(x, y, z, shoulder, elbow, radius - 0.0085, radius - 0.0115);
  return cut(d, Math.max(inside, -beyond - 0.03), 0.002);
}

// Gives a `tone` the fine threads and the shade of cloth.
export const finishCloth = (tone, x, y, z, open) =>
  tone.multiplyScalar(
    lerp(0.4, 1, open) *
      (1 + 0.05 * noise(x * 420, y * 160, z * 420) + 0.07 * noise(x * 25, y * 25, z * 25))
  );

// A cotton cloth in one colour, which takes light on both sides.
export const createClothMaterial = () =>
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    side: THREE.DoubleSide
  });

// Gives a ready shape one colour.
export function paintPlain(geometry, hex) {
  const { r, g, b } = new THREE.Color(hex);
  const { count } = geometry.attributes.position;
  const values = Float32Array.from({ length: count * 3 }, (_, i) => [r, g, b][i % 3]);
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}
