import * as THREE from 'three';
import { box, limb } from '../../geometry.js';

const SIDES = [-1, 1];
export const DARK = 0x15171a;

// What riders wear on their heads, shaped for somebody who stands. `add` takes a colour and a
// geometry.

// Open-face shell with a dark visor across the front.
export function addHelmet(add, colour, isNear) {
  const [across, up] = isNear ? [12, 7] : [7, 4];
  const shell = (radius, ...range) =>
    new THREE.SphereGeometry(radius, across, up, ...range)
      .scale(1, 1.08, 1.14)
      .translate(0, 1.635, 0.006);
  add(colour, shell(0.125, 0, Math.PI * 2, 0, Math.PI * 0.66));
  add(DARK, shell(0.128, Math.PI * 1.17, Math.PI * 0.66, Math.PI * 0.36, Math.PI * 0.24));
}

// Scarf wrapped round the whole face with sunglasses on top, against Pune's dust and sun.
export function addScarf(add, colour, rounded) {
  add(
    colour,
    rounded(
      [
        [0, 1.4, 0.01, 0.105, 0.095],
        [0, 1.47, 0.005, 0.075, 0.08],
        [0, 1.55, -0.002, 0.083, 0.102],
        [0, 1.65, 0.004, 0.088, 0.108],
        [0, 1.73, 0.01, 0.062, 0.08],
        [0, 1.76, 0.012, 0.012, 0.016]
      ],
      12
    )
  );
  for (const side of SIDES)
    add(DARK, box(0.056, 0.042, 0.02, side * 0.034, 1.62, -0.104));
  // Knotted at the back of the neck, with the ends flapping behind.
  const knot = [0, 1.53, 0.095];
  add(colour, limb(knot, [0.045, 1.44, 0.2], 0.018, { capSegments: 1, sides: 4 }));
  add(colour, limb(knot, [-0.03, 1.4, 0.17], 0.018, { capSegments: 1, sides: 4 }));
}
