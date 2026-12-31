import * as THREE from 'three';
import { createRandom } from '../../../../shared/random.js';
import { box } from '../../../geometry.js';
import { createNoiseLayer } from '../../../noise.js';

const random = createRandom(1935);
const broad = createNoiseLayer(8, random);
const streaks = createNoiseLayer(48, random);
// Metres until the pattern of the stains repeats.
const REPEAT = 16;
const wrap = (value) => value - Math.floor(value);

// Darkens a shape from point to point. `getShade` takes the place { x, y, z } and gives 1 for the plain colour.
export function shade(geometry, getShade) {
  const { position } = geometry.attributes;
  const values = Array.from({ length: position.count }, (_, i) =>
    getShade({ x: position.getX(i), y: position.getY(i), z: position.getZ(i) })
  );
  return geometry.setAttribute('shade', new THREE.Float32BufferAttribute(values, 1));
}

// How dark decades of rain have made old plaster `along` a wall at height y: streaks that run down from its `top`, soot
// above its `foot`, and large blotches.
export function getStain(along, y, { top, foot }) {
  const column = wrap(along / REPEAT);
  const blotch = broad(column, wrap(y / REPEAT + 0.3));
  const streak = Math.max(0, streaks(column, wrap(y / 90)) - 0.38) / 0.62;
  const below = Math.exp(-Math.max(0, top - y) / 1.1);
  const above = Math.exp(-Math.max(0, y - foot) / 0.3);
  return Math.max(0.24, 1 - 0.85 * streak * below - 0.3 * above - 0.34 * blotch);
}

// One half of a wooden shutter with slats, `width` by `height`, hinged at x = 0 and reaching to the right. `lean`
// is how far the slats are tilted.
export function createShutter(width, height, slats, lean) {
  const frame = 0.055;
  return {
    wood: [
      ...[frame / 2, width - frame / 2].map((x) => box(frame, height, 0.04, x, 0, 0)),
      ...[-1, 0, 1].map((side) =>
        box(width - frame * 2, 0.07, 0.036, width / 2, side * (height / 2 - 0.035), 0)
      )
    ],
    slat: Array.from({ length: slats }, (_, i) =>
      new THREE.BoxGeometry(width - frame * 2, (height / slats) * 0.86, 0.012)
        .rotateX(lean)
        .translate(width / 2, ((i + 0.5) / slats - 0.5) * (height - 0.1), 0)
    )
  };
}

// A tall window in an old wall, facing +z with its middle at the origin: a plaster frame with a sill and a hood, and two
// shutters that are `open` by so many radians.
export function createWindow({ width, height, open = 0, slats = 9 }) {
  const jamb = 0.13;
  const shutters = [-1, 1].map((side) => {
    // The right half is turned round, and its slats have to slope outwards as well.
    const half = createShutter(width / 2 - 0.01, height, slats, -side * 0.5);
    return Object.fromEntries(
      Object.entries(half).map(([name, shapes]) => [
        name,
        shapes.map((shape) =>
          (side > 0 ? shape.rotateY(Math.PI) : shape)
            .rotateY(side * open)
            .translate((side * width) / 2, 0, 0.05)
        )
      ])
    );
  });
  return {
    trim: [
      ...[-1, 1].map((side) =>
        box(jamb, height + 0.1, 0.16, side * (width / 2 + jamb / 2), 0, 0.04)
      ),
      box(width + jamb * 2 + 0.12, 0.12, 0.2, 0, height / 2 + 0.09, 0.05),
      box(width + jamb * 2 + 0.24, 0.06, 0.28, 0, height / 2 + 0.18, 0.07),
      box(width + jamb * 2 + 0.2, 0.08, 0.26, 0, -height / 2 - 0.05, 0.07)
    ],
    hole: [box(width, height, 0.02, 0, 0, 0.005)],
    wood: shutters.flatMap(({ wood }) => wood),
    slat: shutters.flatMap(({ slat }) => slat)
  };
}

// Moves all shapes of a part with `place`.
export function placePart(part, place) {
  return Object.fromEntries(
    Object.entries(part).map(([name, shapes]) => [name, shapes.map(place)])
  );
}
