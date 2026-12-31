import * as THREE from 'three';
import { createRaisedText } from '../raisedLetters.js';

// Splits solid letters into their bright fronts and their darker sides, and leaves out their backs.
function splitLetters(letters) {
  const { position, normal } = letters.attributes;
  const corners = { face: [], side: [] };
  for (let i = 0; i < position.count; i += 3) {
    if (normal.getZ(i) < -0.5) continue;
    corners[normal.getZ(i) > 0.5 ? 'face' : 'side'].push(i, i + 1, i + 2);
  }
  return Object.entries(corners).map(([name, list]) => {
    const part = new THREE.BufferGeometry();
    for (const [key, attribute] of [
      ['position', position],
      ['normal', normal]
    ]) {
      const values = list.flatMap((i) => [
        attribute.getX(i),
        attribute.getY(i),
        attribute.getZ(i)
      ]);
      part.setAttribute(key, new THREE.Float32BufferAttribute(values, 3));
    }
    return [name, part];
  });
}

// Raised letters for a sign. Each text is { text, x, y, size } with the middle of its baseline, `face` and `side` are
// their names in looks.js, and `place` puts a shape with its baseline at its own height on the sign. Returns the `parts`
// and the `rooms` { from, to, bottom, top } that the texts take.
export function createSignLetters(texts, { face, side, depth, place }) {
  const parts = { [face]: [], [side]: [] };
  const rooms = [];
  for (const { text, x, y, size } of texts) {
    const letters = createRaisedText(text, { size, depth });
    // Only in the tests, which cannot draw.
    if (!letters) continue;
    letters.computeBoundingBox();
    const { min, max } = letters.boundingBox;
    rooms.push({
      from: x + min.x,
      to: x + max.x,
      bottom: y + min.y,
      top: y + max.y
    });
    for (const [name, part] of splitLetters(letters)) {
      parts[name === 'face' ? face : side].push(place(part.translate(0, y, 0), x));
    }
  }
  return { parts, rooms };
}

// How much of the light round the letters reaches a place (x, y) on the sign, from 0 to 1 beside them.
export function getHalo(rooms, x, y, reach) {
  const away = rooms.map(({ from, to, bottom, top }) =>
    Math.hypot(Math.max(0, from - x, x - to), Math.max(0, bottom - y, y - top))
  );
  return Math.max(0, 1 - Math.min(Infinity, ...away) / reach) ** 2;
}

// Lays the light round the letters on a flat sign, in `colour`.
export function addHalo(geometry, rooms, { colour, reach }) {
  const { position } = geometry.attributes;
  const halo = Array.from({ length: position.count }, (_, i) => {
    const share = getHalo(rooms, position.getX(i), position.getY(i), reach);
    return colour.map((channel) => channel * share);
  });
  return geometry.setAttribute('halo', new THREE.Float32BufferAttribute(halo.flat(), 3));
}
