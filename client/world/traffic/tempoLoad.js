import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { lerp } from '../../../shared/math.js';
import { connectRows, createMesh } from '../street/carBuild.js';
import { pole } from '../street/pole.js';
import { createPicturedBox, showPicture } from './tempoParts.js';
import { BED, TEMPO } from './tempoShape.js';

// The part of the open back that things can stand on.
const ROOM = { side: 0.69, from: -0.4, to: 1.83 };
const ROPE_RADIUS = 0.0085;
// Where a rope is tied below the edge of a wall, and where it bends over it, as [out from the middle, height].
const KNOT = [0.768, 0.6];
const KNOT_OVER_TARPAULIN = [0.798, 0.6];
const RAIL = [0.772, 1.03];
const RAIL_OVER_TARPAULIN = [0.8, 1.03];
// A pile this much higher than its neighbours is common, but nothing is higher than the cab.
const HIGHEST = 1.74;

// Something in the load: `size` is [width, height, depth] and `y` where its bottom is.
const place = (kind, size, [x, y, z], yaw = 0, tint = 0) => ({
  kind,
  size,
  x,
  y,
  z,
  yaw,
  tint
});

// Piles of cartons of many sizes, two next to each other. Every carton hides those below it.
function stackCartons(random) {
  const things = [];
  const piles = 4;
  const depth = (ROOM.to - ROOM.from) / piles;
  for (const side of [-1, 1]) {
    for (let i = 0; i < piles; i++) {
      const z = ROOM.from + (i + 0.5) * depth;
      const goal = Math.min(
        HIGHEST,
        1.36 + 0.42 * random() - (i === piles - 1 ? 0.2 : 0)
      );
      let y = BED.floor;
      while (y < goal - 0.12) {
        const height = y === BED.floor ? 0.4 + 0.1 * random() : 0.22 + 0.14 * random();
        const size = [0.66 - 0.07 * random(), height, depth - 0.02 - 0.07 * random()];
        const yaw = (random() - 0.5) * 0.09;
        things.push(
          place(
            random() < 0.35 ? 'plainCarton' : 'carton',
            size,
            [side * 0.345, y, z],
            yaw,
            Math.floor(random() * 3)
          )
        );
        y += height + 0.002;
      }
    }
  }
  return things;
}

// Sacks in layers that lie across each other, fewer the higher. Those behind the walls are never seen, so a box stands for them.
function heapSacks(random) {
  const things = [place('filler', [1.36, 0.31, 1.95], [0, BED.floor, 0.68])];
  const layers = [
    { y: 0.98, across: [-0.345, 0.345], rows: 5, reach: 0.98 },
    { y: 1.14, across: [-0.43, 0.43], rows: 3, reach: 0.96, isTurned: true },
    { y: 1.29, across: [-0.3, 0.3], rows: 4, reach: 0.84 },
    { y: 1.44, across: [-0.24, 0.24], rows: 2, reach: 0.64, isTurned: true }
  ];
  const middle = (ROOM.from + ROOM.to) / 2 - 0.04;
  for (const { y, across, rows, reach, isTurned = false } of layers) {
    const depth = ((ROOM.to - ROOM.from) * reach) / rows;
    for (let row = 0; row < rows; row++) {
      for (const x of across) {
        const z = middle + (row - (rows - 1) / 2) * depth + (random() - 0.5) * 0.05;
        const size = [0.74, 0.2 + 0.04 * random(), isTurned ? 0.5 : 0.48];
        const slant = (random() - 0.5) * 0.24;
        // The writing faces outwards.
        const yaw = slant + (isTurned ? Math.sign(x) * (Math.PI / 2) : 0);
        const sag = (random() - 0.5) * 0.03;
        const tint = random() < 0.62 ? 0 : 1;
        things.push(place('sack', size, [x, y + sag, z], yaw, tint));
      }
    }
  }
  return things;
}

// Crates of tomatoes at the back, next to a heap below a tarpaulin.
function stackCrates(random) {
  const things = [];
  const [width, height, depth] = [0.45, 0.27, 0.35];
  for (let row = 0; row < 3; row++) {
    for (const column of [-1, 0, 1]) {
      const count =
        3 +
        (random() < (row === 0 ? 0.8 : 0.25) ? 1 : 0) -
        (row === 2 && column === 0 ? 1 : 0);
      const tint = Math.floor(random() * 3);
      for (let i = 0; i < count; i++) {
        const isTop = i === count - 1;
        const at = [
          column * (width + 0.012),
          BED.floor + i * height,
          0.96 + row * (depth + 0.012)
        ];
        const yaw = (random() - 0.5) * 0.04;
        things.push(
          place(isTop ? 'fullCrate' : 'crate', [width, height, depth], at, yaw, tint)
        );
      }
    }
  }
  return things;
}

// The tarpaulin as [out from the middle, height] from the middle to its hem, over a load of `height`.
const TARPAULIN = { from: -0.41, to: 0.76, height: 1.6 };
const TARPAULIN_PATH = [
  [0, 0.03],
  [0.2, 0.025],
  [0.4, 0.01],
  [0.56, -0.01],
  [0.655, -0.07],
  [0.7, -0.24],
  [0.715, -0.44],
  [0.755, -0.565],
  [0.779, -0.6],
  [0.782, -0.7],
  [0.785, -0.8]
];

// Height of the tarpaulin at a place of its path. What lies below makes it lumpy.
function getTarpaulinPoint([out, drop], side, z) {
  const share = (z - TARPAULIN.from) / (TARPAULIN.to - TARPAULIN.from);
  const isLoose = out < 0.72;
  const lump =
    0.045 * Math.sin(z * 9 + side * out * 5) +
    0.03 * Math.sin(z * 17 + side * out * 9 + 1);
  const fold = out > 0.6 ? 0.012 * Math.sin(z * 34 + side) : 0;
  // It slopes down to the back.
  const y =
    TARPAULIN.height + drop + (isLoose ? lump : 0) - (isLoose ? 0.1 * share ** 3 : 0);
  return [side * (out + (isLoose ? fold : fold * 0.5)), y, z];
}

// The sheet over the front half of the load, which hangs down at both of its ends.
function createTarpaulin(detail) {
  const { from, to } = TARPAULIN;
  const step = { near: 1, middle: 2, far: 5 }[detail];
  const half = TARPAULIN_PATH.filter((_, i) => i % step === 0);
  const across = [
    ...half.toReversed().map((point) => [point, 1]),
    ...half.slice(1).map((point) => [point, -1])
  ];
  const stations = { near: 15, middle: 7, far: 2 }[detail];
  // How far down each row hangs: both ends reach the walls.
  const rows = [
    [from, 0.62],
    [from, 0.2],
    ...Array.from({ length: stations }, (_, i) => [
      lerp(from + 0.04, to - 0.05, i / (stations - 1)),
      0
    ]),
    [to, 0.2],
    [to + 0.012, 0.62]
  ];
  const points = [];
  const uvs = [];
  rows.forEach(([z, down], i) => {
    across.forEach(([path, side], j) => {
      const [x, y] = getTarpaulinPoint(path, side, z);
      points.push([x, Math.max(Math.min(y, 0.8), y - down), z]);
      uvs.push(
        TEMPO.atlas.getUv('tarpaulin', 1 - j / (across.length - 1), i / (rows.length - 1))
      );
    });
  });
  // The rows run away from who looks down on them from behind.
  return createMesh(points, connectRows(rows.length, across.length).reverse(), uvs);
}

// A sack around the origin, which its own weight has flattened. It is long across the truck.
function createSack([width, height, depth], detail) {
  const [around, up] = { near: [10, 6], middle: [7, 4] }[detail];
  const sack = new THREE.SphereGeometry(1, around, up);
  const { position, uv } = sack.attributes;
  const square = (value, power) => Math.sign(value) * Math.abs(value) ** power;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)].map(
      (value) => (Math.abs(value) < 1e-6 ? 0 : value)
    );
    const [wide, deep] = [square(x, 0.55), square(z, 0.6)];
    // Both ends are sewn flat.
    const thick = square(y, 0.75) * (1 - 0.78 * Math.abs(wide) ** 7);
    position.setXYZ(i, (wide * width) / 2, (thick * height) / 2, (deep * depth) / 2);
    // The picture goes round it, from the bottom over the top to the bottom.
    const round = Math.atan2(deep, thick) / (Math.PI * 2);
    uv.setXY(i, 0.5 + wide * 0.49, 0.5 - round * 0.98);
  }
  sack.computeVertexNormals();
  return showPicture(sack, 'sack');
}

const BOX_PICTURES = {
  carton: { sides: 'cartonSide', top: 'cartonTop' },
  plainCarton: { sides: 'cartonTop', top: 'cartonTop' },
  crate: { sides: 'crate' },
  fullCrate: { sides: 'crate', top: 'produce' },
  // From far away a box will do for a sack.
  sack: { sides: 'sack', top: 'sack' },
  filler: { top: 'sack' }
};

// The geometry of one thing in the load, where it lies.
function createThing({ kind, size, x, y, z, yaw }, detail) {
  const geometry =
    kind === 'sack' && detail !== 'far'
      ? createSack(size, detail)
      : createPicturedBox(size, BOX_PICTURES[kind]);
  return geometry.rotateY(yaw).translate(x, y + size[1] / 2, z);
}

const TINTS = {
  carton: ['cartonBrown', 'cartonPale', 'cartonDark'],
  plainCarton: ['cartonBrown', 'cartonPale', 'cartonDark'],
  sack: ['sackWhite', 'sackJute'],
  filler: ['sackJute'],
  crate: ['crateRed', 'crateBlue', 'crateGreen'],
  fullCrate: ['crateRed', 'crateBlue', 'crateGreen']
};
export const LOAD_COLOURS = {
  cartonBrown: 0xb08350,
  cartonPale: 0xc79f6b,
  cartonDark: 0x7f5b36,
  sackWhite: 0xcfcabb,
  sackJute: 0xa98a5a,
  crateRed: 0xa3271c,
  crateBlue: 0x23548e,
  crateGreen: 0x2f7a46,
  tarpaulin: 0xe0a41c,
  rope: 0xcbb98a
};

// Turns below 0 are those that bend over something.
const getTurn = ([ax, ay], [bx, by], [cx, cy]) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

// The shortest way for a tight rope from the left end over all points [x, y] to the right end.
export function tightenRope(points) {
  const taut = [];
  for (const point of points.toSorted((a, b) => a[0] - b[0])) {
    while (taut.length > 1 && getTurn(taut.at(-2), taut.at(-1), point) >= 0) taut.pop();
    taut.push(point);
  }
  return taut;
}

// A rope across the truck at `z`, over everything below it and tied to a hook on each side.
function createRope(things, hasTarpaulin, z) {
  const isCovered = hasTarpaulin && z < TARPAULIN.to;
  const [knot, rail] = isCovered
    ? [KNOT_OVER_TARPAULIN, RAIL_OVER_TARPAULIN]
    : [KNOT, RAIL];
  const points = [rail, [-rail[0], rail[1]]];
  for (const thing of things) {
    const [long, height, short] = thing.size;
    const isTurned = Math.abs(Math.sin(thing.yaw)) > 0.7;
    const [width, depth] = isTurned ? [short, long] : [long, short];
    if (Math.abs(thing.z - z) > depth / 2) continue;
    // Sacks are round, and give way.
    const isSoft = thing.kind === 'sack';
    const half = width * (isSoft ? 0.36 : 0.5) + 0.004;
    const up = thing.y + height - (isSoft ? 0.012 : -0.006);
    points.push([thing.x - half, up], [thing.x + half, up]);
    if (!isSoft) continue;
    const belly = thing.y + height / 2;
    points.push(
      [thing.x - width / 2 - 0.012, belly],
      [thing.x + width / 2 + 0.012, belly]
    );
  }
  if (isCovered) {
    for (const side of [-1, 1]) {
      for (const path of TARPAULIN_PATH.filter(([out]) => out < 0.72)) {
        const [x, y] = getTarpaulinPoint(path, side, z);
        points.push([x * 1.008, y + 0.008]);
      }
    }
  }
  const way = [[-knot[0], knot[1]], ...tightenRope(points), knot];
  return way.slice(1).map(([x, y], i) => pole([...way[i], z], [x, y, z], ROPE_RADIUS));
}

const LOADS = {
  cartons: { stack: stackCartons, ropes: [-0.15, 0.42, 1.0, 1.58] },
  sacks: { stack: heapSacks, ropes: [0.42, 1.0] },
  crates: { stack: stackCrates, ropes: [-0.15, 0.42, 1.58], hasTarpaulin: true }
};

// What a tempo carries, by the name of one of LOADS, as parts by the name of their colour in LOAD_COLOURS.
export function createLoad({ load, seed }, detail) {
  const { stack, ropes, hasTarpaulin = false } = LOADS[load];
  const things = stack(createRandom(seed));
  const parts = things.map((thing) => ({
    [TINTS[thing.kind][thing.tint]]: [createThing(thing, detail)]
  }));
  if (hasTarpaulin) parts.push({ tarpaulin: [createTarpaulin(detail)] });
  if (detail !== 'far') {
    parts.push({ rope: ropes.flatMap((z) => createRope(things, hasTarpaulin, z)) });
  }
  return parts;
}
