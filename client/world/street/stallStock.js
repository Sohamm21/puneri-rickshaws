import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { createCrate, createSheet, paint } from './stallParts.js';
import { GARMENT_NAMES } from './stallPictures.js';

// Where the goods are: on a table, and on the rail behind it. +x faces the road.
export const TABLE = { top: 0.7, front: 0.55, back: -0.45, halfLength: 1, hem: 0.24 };
export const RAIL = { x: -0.6, y: 2.1, halfLength: 1.15 };
const GARMENT = { count: 8, width: 0.62, height: 0.94 };
const BAGS = ['handbag', 'backpack', 'tote', 'belts', 'backpack', 'handbag'];
const DYES = [
  0xb3261f, 0x27407a, 0xd9b02c, 0x1f8a86, 0xa3245e, 0xe4dcc6, 0x2c5a45, 0xcf7a52
];

// Evenly spaced positions from -length / 2 to length / 2.
function spaceOut(count, length) {
  return Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * length);
}

// Something with its own outline that hangs from the rail at `z`, `drop` metres below it. From nearby
// it has a front and a back that bulge, so that it looks like more than paper.
function createHanging(picture, { z, size: [width, height], yaw, drop = 0 }, detail) {
  const [columns, rows] = detail.garment;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return (detail.isNear ? [1, -1] : [1]).map((side) =>
    createSheet(
      (across, up) => {
        const along = (0.5 - across) * width;
        const body = 1 - (across * 2 - 1) ** 2;
        const loose = (1 - up) * Math.sin(across * 13 + z * 9) * 0.022;
        const out = detail.isNear ? side * 0.045 * body + loose : 0;
        return [
          RAIL.x + out * cos - along * sin,
          RAIL.y + 0.03 - drop - (1 - up) * height,
          z + along * cos + out * sin
        ];
      },
      columns,
      rows,
      picture
    )
  );
}

// A board that leans back, from its foot at `x` to its top `height` metres higher.
function createDisplay(picture, { x, lean, height, from, to }) {
  return createSheet(
    (across, up) => [
      x - lean * up,
      TABLE.top + 0.02 + height * up,
      lerp(to, from, across)
    ],
    1,
    1,
    picture
  );
}

function createClothes(detail, random) {
  const hanging = spaceOut(GARMENT.count, 2.1).flatMap((z, i) => {
    const name = GARMENT_NAMES[(i * 3 + Math.floor(random() * 3)) % GARMENT_NAMES.length];
    const scale = 0.92 + random() * 0.14;
    const size = [GARMENT.width * scale, GARMENT.height * scale];
    return createHanging(name, { z, size, yaw: (random() - 0.5) * 0.9 }, detail);
  });
  const piles = [-0.2, 0.28].flatMap((x) =>
    spaceOut(4, 1.9).map((z) =>
      createCrate(
        [0.3 + random() * 0.05, 0.09 + random() * 0.14, 0.34 + random() * 0.05],
        {
          x: x + (random() - 0.5) * 0.06,
          y: TABLE.top,
          z: z + (random() - 0.5) * 0.08,
          yaw: (random() - 0.5) * 0.4
        },
        {
          side: 'foldedSide',
          top: 'foldedTop',
          tint: DYES[Math.floor(random() * DYES.length)]
        }
      )
    )
  );
  return [...hanging, ...piles];
}

// Two slanted boards, and bangles on rods in front of them.
function createJewellery({ isNear }) {
  const place = { x: 0.2, lean: 0.42, height: 0.55 };
  const boards = [
    createDisplay('jewellery', { ...place, from: -0.98, to: -0.02 }),
    createDisplay('jewellery', { ...place, from: 0.02, to: 0.98 })
  ];
  if (!isNear) return boards;
  const rods = [-0.5, 0.5].map((z) =>
    paint(
      new THREE.CylinderGeometry(0.045, 0.045, 0.7, 8, 1, true),
      'bangles',
      0xffffff,
      {
        isTurned: true
      }
    )
      .rotateX(Math.PI / 2)
      .translate(0.36, TABLE.top + 0.06, z)
  );
  return [...boards, ...rods];
}

// Sunglasses and phone covers on an upright panel, with plain cardboard behind.
function createShades({ isNear }) {
  const place = { x: -0.12, lean: 0.16, height: 0.95 };
  const back = { ...place, x: -0.14, from: -0.98, to: 0.98 };
  return [
    createDisplay('sunglasses', { ...place, from: -0.98, to: -0.02 }),
    createDisplay('phoneCovers', { ...place, from: 0.02, to: 0.98 }),
    ...(isNear ? [createDisplay('cardboard', back)] : [])
  ];
}

// Two rows of books, one higher than the other, and stacks in front.
function createBooks(detail, random) {
  const rows = [
    { x: -0.3, height: 0.42 },
    { x: -0.02, height: 0.23 }
  ].map(({ x, height }) =>
    createCrate(
      [0.17, height, 1.85],
      { x, y: TABLE.top, z: 0 },
      {
        side: 'spines',
        top: 'cardboard'
      }
    )
  );
  const stacks = spaceOut(5, 1.8).map((z) =>
    createCrate(
      [0.17, 0.08 + random() * 0.14, 0.24],
      { x: 0.38, y: TABLE.top, z, yaw: (random() - 0.5) * 0.5 },
      { side: 'spines', top: 'covers', isTurned: true }
    )
  );
  return [...rows, ...stacks];
}

function createBags(detail, random) {
  return spaceOut(BAGS.length, 2).flatMap((z, i) => {
    const yaw = (random() - 0.5) * 0.6;
    return createHanging(
      BAGS[i],
      { z, size: [0.56, 0.56], yaw, drop: random() * 0.12 },
      detail
    );
  });
}

// What each kind of stall sells: the picture of what lies flat on its table, whether it has a rail,
// and a function for everything that stands or hangs.
export const STOCK = {
  clothes: { table: 'clothPlain', hasRail: true, create: createClothes },
  jewellery: { table: 'trays', hasRail: false, create: createJewellery },
  shades: { table: 'trays', hasRail: false, create: createShades },
  books: { table: 'covers', hasRail: false, create: createBooks },
  bags: { table: 'chappals', hasRail: true, create: createBags }
};
