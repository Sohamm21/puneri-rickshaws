import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { findOnPicture } from './litterPictures.js';

const WRAPPERS = ['wrapperRed', 'wrapperGreen', 'wrapperBlue'];
const RING = 5;

// Triangles from rows that all have the same number of { at: [x, y, z], uv: [across, up] }.
function stitch(rows, picture) {
  const corners = [];
  for (let row = 0; row < rows.length - 1; row++) {
    for (let i = 0; i < rows[row].length - 1; i++) {
      const [a, b] = [rows[row][i], rows[row][i + 1]];
      const [c, d] = [rows[row + 1][i], rows[row + 1][i + 1]];
      corners.push(a, c, b, b, c, d);
    }
  }
  return corners.map(({ at, uv }) => ({ at, uv: findOnPicture(picture, ...uv) }));
}

// Something flat, `width` by `length` metres.
function flat(picture, width, length) {
  const row = (up) =>
    [0, 1].map((across) => ({
      at: [(across - 0.5) * width, 0, (0.5 - up) * length],
      uv: [across, up]
    }));
  return stitch([row(0), row(1)], picture);
}

// A sheet with a fold across the middle and a corner that sticks up.
function folded(picture, width, length, random) {
  const heights = [
    [0, random() * 0.05],
    [0.015 + random() * 0.05, 0.01 + random() * 0.03],
    [random() * 0.03, 0]
  ];
  return stitch(
    heights.map((pair, row) =>
      pair.map((height, across) => ({
        at: [(across - 0.5) * width, height, (0.5 - row / 2) * length],
        uv: [across, row / 2]
      }))
    ),
    picture
  );
}

// A round thing from its bottom to its top, through [radius, height, up on the picture] rings.
// `wobble` makes it uneven.
function turned(picture, rings, random, wobble = 0) {
  const uneven = Array.from({ length: RING }, () => 1 - random() * wobble);
  return stitch(
    rings.map(([radius, height, up]) =>
      Array.from({ length: RING + 1 }, (_, i) => {
        const angle = (i / RING) * Math.PI * 2;
        const reach = radius * uneven[i % RING];
        return {
          at: [Math.cos(angle) * reach, height, Math.sin(angle) * reach],
          uv: [i / RING, up]
        };
      })
    ),
    picture
  );
}

// Lays something that stands on its side, on the ground.
function layDown(corners, radius) {
  return corners.map(({ at: [x, y, z], uv }) => ({
    at: [x, Math.max(0, z + radius), y],
    uv
  }));
}

// Each kind of litter as corners of triangles, lying around the origin. `light` is how easily the
// wind of a passing vehicle takes it along, from 0 to 1.
const SHAPES = {
  leaves: {
    light: 0.8,
    build: (random) => {
      const size = lerp(0.45, 0.75, random());
      return flat(random() < 0.6 ? 'fewLeaves' : 'leaves', size, size);
    }
  },
  petals: { light: 0.4, build: () => flat('petals', 0.34, 0.34) },
  butts: { light: 0, build: () => flat('butts', 0.42, 0.42) },
  wrapper: {
    light: 0.9,
    build: (random) => {
      const picture = WRAPPERS[Math.floor(random() * WRAPPERS.length)];
      return folded(picture, 0.17, 0.2, random);
    }
  },
  paper: { light: 0.9, build: (random) => folded('paper', 0.21, 0.27, random) },
  newspaper: { light: 0.5, build: (random) => folded('newspaper', 0.46, 0.4, random) },
  cardboard: { light: 0, build: (random) => folded('cardboard', 0.42, 0.36, random) },
  crumpled: {
    light: 0.6,
    build: (random) =>
      turned(
        random() < 0.7 ? 'paper' : 'newspaper',
        [
          [0.035, 0, 0.3],
          [0.055, 0.045, 0.5],
          [0, 0.085, 0.7]
        ],
        random,
        0.45
      )
  },
  bag: {
    light: 1,
    build: (random) =>
      turned(
        'bag',
        [
          [0.17, 0, 0.32],
          [0.12, 0.07, 0.5],
          [0, 0.1 + random() * 0.05, 0.66]
        ],
        random,
        0.5
      )
  },
  cup: {
    light: 0.5,
    build: (random) => {
      const side = turned(
        'cup',
        [
          [0, 0, 0],
          [0.026, 0, 0.05],
          [0.037, 0.085, 1]
        ],
        random
      );
      return random() < 0.75 ? layDown(side, 0.034) : side;
    }
  },
  bottle: {
    light: 0.1,
    build: (random) =>
      layDown(
        turned(
          'bottle',
          [
            [0.036, 0, 0],
            [0.036, 0.17, 0.75],
            [0.014, 0.215, 0.9],
            [0.014, 0.235, 1]
          ],
          random,
          0.15
        ),
        0.034
      )
  },
  coconut: {
    light: 0,
    build: (random) =>
      turned(
        'coconut',
        [
          [0.05, 0, 0.1],
          [0.095, 0.07, 0.4],
          [0.075, 0.15, 0.78],
          [0, 0.11, 0.98]
        ],
        random,
        0.12
      )
  }
};

// The shape of one piece from litter.js, as { corners, light }.
export function buildPiece({ kind, size, shape }) {
  const { light, build } = SHAPES[kind];
  const scale = lerp(1, 1.45, size);
  const corners = build(createRandom(Math.floor(shape * 1e6))).map(({ at, uv }) => ({
    at: at.map((value) => value * scale),
    uv
  }));
  return { corners, light };
}

const KERB_FACE = { bottom: 0.035, top: 0.155 };
const OFF_WALL = 0.025;
const LAMP_WRAP = { radius: 0.125, reach: 1.1, bottom: 0.2, height: 0.42 };

// A stain that bends around the foot of a lamp post.
function wrapStain(picture) {
  const { radius, reach, bottom, height } = LAMP_WRAP;
  const row = (up) =>
    Array.from({ length: 4 }, (_, i) => {
      const angle = lerp(-reach, reach, i / 3);
      return {
        at: [Math.sin(angle) * radius, bottom + up * height, Math.cos(angle) * radius],
        uv: [i / 3, up]
      };
    });
  return stitch([row(0), row(1)], picture);
}

// The shape of one stain from litter.js, facing +z, with its foot on the ground.
export function buildStain({ surface, size, shape }) {
  const picture = shape < 0.6 ? 'stain' : 'splash';
  if (surface === 'lamp') return { corners: wrapStain(picture), light: 0 };
  const isKerb = surface === 'kerb';
  const width = isKerb ? lerp(0.25, 0.5, size) : lerp(0.35, 0.6, size);
  const bottom = isKerb ? KERB_FACE.bottom : 0.03;
  const top = isKerb ? KERB_FACE.top : bottom + width * 0.62;
  const row = (up) =>
    [0, 1].map((across) => ({
      at: [(across - 0.5) * width, lerp(bottom, top, up), OFF_WALL],
      uv: [across, up]
    }));
  return { corners: stitch([row(0), row(1)], picture), light: 0 };
}
