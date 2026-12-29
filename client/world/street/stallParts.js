import * as THREE from 'three';
import { box, loft } from '../../geometry.js';
import { pole } from './pole.js';
import { findOnStall } from './stallPictures.js';

const WHITE = 0xffffff;
// Where BoxGeometry has the points of its top, and the triangles of its bottom.
const BOX_TOP = 8;
const BOX_BOTTOM = { start: 18, count: 6 };

// Puts one picture of stallPictures.js on a shape whose `uv` goes from 0 to 1, in a `tint`. With
// `isTurned` the picture lies on its side. Returns the shape.
export function paint(geometry, picture, tint = WHITE, { isTurned = false } = {}) {
  const { uv, position } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const [across, up] = [uv.getX(i), uv.getY(i)];
    uv.setXY(i, ...findOnStall(picture, isTurned ? up : across, isTurned ? across : up));
  }
  const colour = new THREE.Color(tint);
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) colour.toArray(colours, i * 3);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

// A sheet of cloth or board. `pointAt` turns a place on its picture, from 0 to 1 across and up, into
// [x, y, z]. A sheet can show only the top `share` of its picture.
export function createSheet(pointAt, columns, rows, picture, tint, share = 1) {
  const steps = (count) => Array.from({ length: count + 1 }, (_, i) => i / count);
  const places = steps(rows).map((up) => steps(columns).map((across) => [across, up]));
  const sheet = loft(places.map((row) => row.map((place) => pointAt(...place))));
  const uvs = places.flat().flatMap(([across, up]) => [across, 1 - (1 - up) * share]);
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return paint(sheet, picture, tint);
}

// A box standing on y, without the bottom that nobody sees. `side` and `top` are its pictures.
export function createCrate(
  [width, height, depth],
  { x, y, z, yaw = 0 },
  { side, top = side, tint, isTurned = false }
) {
  const crate = paint(box(width, height, depth, 0, height / 2, 0), side, tint, {
    isTurned
  });
  [
    [0, 1],
    [1, 1],
    [0, 0],
    [1, 0]
  ].forEach((corner, i) =>
    crate.attributes.uv.setXY(BOX_TOP + i, ...findOnStall(top, ...corner))
  );
  const index = [...crate.index.array];
  index.splice(BOX_BOTTOM.start, BOX_BOTTOM.count);
  crate.setIndex(index);
  crate.clearGroups();
  return crate.rotateY(yaw).translate(x, y, z);
}

// A thin rod in one colour.
export function createRod(from, to, radius, tint, picture = 'white') {
  return paint(pole(from, to, radius), picture, tint);
}
