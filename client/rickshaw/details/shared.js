import * as THREE from 'three';
import { limb } from '../../geometry.js';
import { getRoofY } from '../hood.js';

// What the details of several autos are made of. All sizes are in metres. x is right, y is up and -z is the front.

export const SIDES = [-1, 1];
export const GLOSS = [0.24, 0];
export const MATT = [0.7, 0];
export const CLOTH = [0.85, 0];
export const BRASS = { colour: 0xb98a3c, finish: [0.24, 1] };
export const THIN = { capSegments: 1, sides: 6 };

export const range = (count) => Array.from({ length: count }, (_, i) => i);

// Thin round strip through points, with few sides because nobody sees them.
export function strip(points, radius, { sides = 5, steps = 2, isClosed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((point) => new THREE.Vector3(...point)),
    isClosed
  );
  return new THREE.TubeGeometry(curve, points.length * steps, radius, sides, isClosed);
}

// The ribs that are pressed into the side panels, in another colour.
export const createSideRibs = (paint, heights = [0.6, 0.68, 0.76]) =>
  SIDES.flatMap((side) =>
    heights.map((y) => ({
      geometry: limb([side * 0.628, y, 0.68], [side * 0.628, y, 1.14], 0.0105, THIN),
      ...paint
    }))
  );

// Places along a cord that hangs down between nails, as [across, down] with `sag` in the middle of each piece.
export function hang(from, to, pieces, sag, perPiece) {
  return range(pieces * perPiece + 1).map((i) => {
    const along = (i % perPiece) / perPiece;
    return [
      from + ((to - from) * i) / (pieces * perPiece),
      4 * sag * along * (1 - along)
    ];
  });
}

// A bar that stands on the roof on low feet, from one [x, z] to the next, `height` metres above the canvas.
export function createRoofRail(corners, height, radius) {
  const points = corners.map(([x, z]) => [x, getRoofY(x, z) + height, z]);
  return points.flatMap(([x, y, z], i) => [
    limb([x, y - height - 0.01, z], [x, y, z], radius * 0.9, THIN),
    ...(i > 0 ? [limb(points[i - 1], [x, y, z], radius, THIN)] : [])
  ]);
}

// A lamp in the shape of a pot that looks ahead, as parts.
export function createRoundLamp([x, y, z], radius, ring) {
  const turned = (points) =>
    new THREE.LatheGeometry(
      points.map(([out, along]) => new THREE.Vector2(out * radius, along * radius)),
      18
    )
      .rotateX(-Math.PI / 2)
      .translate(x, y, z);
  return [
    {
      geometry: turned([
        [0.001, -0.75],
        [0.55, -0.62],
        [0.98, 0],
        [1.12, 0.06],
        [1.12, 0.16],
        [0.96, 0.18]
      ]),
      ...ring
    },
    {
      geometry: turned([
        [0.97, 0.12],
        [0.6, 0.22],
        [0.001, 0.26]
      ]),
      colour: 0xe4e2d6,
      finish: [0.1, 0, 3]
    }
  ];
}
