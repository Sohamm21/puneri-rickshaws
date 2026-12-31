import * as THREE from 'three';
import { box, loft } from '../../../geometry.js';
import { pole } from '../../../world/street/pole.js';
import {
  BACK,
  BAND,
  CORNER,
  createStrip,
  FRONT_LENGTH,
  getPlace,
  LEFT
} from './frontLine.js';
import { createWindow, getStain, placePart, shade } from './oldWall.js';

// The low wing along FC Road: a wall behind a wooden gallery, under a roof of clay tiles.
const WALL = { z: -1.6, right: 0.1, foot: 4, top: 6.68 };
const STAINS = { top: 6.7, foot: 4.4 };
const EAVE = { y: 6.12, z: 0.62 };
const RIDGE = { y: 7.42, z: -3.8 };
const ROOF = { left: LEFT - 0.12, right: 0.45, rows: 12, tile: 0.23 };
const RAIL = { z: 0.28, bottom: 4.42, top: 5.12, right: -0.55 };
const POSTS = [-6.85, -5.05, -3.25, -1.45];
const FLOOR = 4.36;
// The window that is lit in the evening.
export const LIT_WINDOW = {
  x: -3.9,
  y: 5.42,
  z: WALL.z + 0.03,
  width: 0.86,
  height: 1.5
};
const WINDOWS = [
  { x: -5.95, open: 0.1 },
  { x: LIT_WINDOW.x, open: 2.1 },
  { x: -1.75, open: 0.05 }
];

const stain = (geometry) =>
  shade(geometry, ({ x, y, z }) => getStain(x - z + 20, y, STAINS));

// The wall behind the gallery in small pieces, for the stains.
function createWall() {
  const columns = 20;
  const rows = 10;
  return stain(
    loft(
      Array.from({ length: rows + 1 }, (_, row) =>
        Array.from({ length: columns + 1 }, (_, column) => [
          LEFT + ((WALL.right - LEFT) * column) / columns,
          WALL.top - ((WALL.top - WALL.foot) * row) / rows,
          WALL.z
        ])
      )
    )
  );
}

// The end wall under the roof, towards the neighbour.
function createGable() {
  const outline = [
    [BACK, WALL.foot],
    [WALL.z, WALL.foot],
    [WALL.z, 6.7],
    [RIDGE.z, RIDGE.y - 0.05],
    [BACK, 6.9]
  ];
  return stain(
    new THREE.ShapeGeometry(
      new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)))
    )
      .rotateY(-Math.PI / 2)
      .translate(LEFT, 0, 0)
  );
}

// Rows of round clay tiles that lie over each other. Every row is a wavy strip whose lower edge is lifted.
function createTiles() {
  const { left, right, rows, tile } = ROOF;
  const columns = Math.round((right - left) / tile) * 3;
  const slope = { y: EAVE.y - RIDGE.y, z: EAVE.z - RIDGE.z };
  return Array.from({ length: rows }, (_, row) => {
    const createEdge = (share, lift) =>
      Array.from({ length: columns + 1 }, (_, i) => {
        // The two ends of a tile are low and its middle is high.
        const wave = [0, 0.045, 0.045][i % 3];
        // No row of an old roof is quite straight.
        const sag =
          0.015 * Math.sin(i * 0.09 + row) + 0.05 * Math.sin((i / columns) * Math.PI);
        return [
          left + ((right - left) * i) / columns,
          RIDGE.y + slope.y * share + wave + lift - sag,
          RIDGE.z + slope.z * share
        ];
      });
    const strip = loft([
      createEdge(row / rows, 0),
      createEdge((row + 1.12) / rows, 0.045)
    ]);
    return shade(strip, ({ x }) => {
      const number = Math.floor((x - left) / tile + 0.001);
      const luck = Math.abs(Math.sin(number * 12.99 + row * 78.23) * 43758.5) % 1;
      return 0.6 + 0.5 * luck;
    });
  });
}

// The roof from outside and its boards from below, on rafters.
function createRoof() {
  const { left, right } = ROOF;
  const spacing = 0.55;
  const slope = (RIDGE.y - EAVE.y) / (RIDGE.z - EAVE.z);
  const middle = WALL.z / 2 - 0.15;
  const across = (y, z) => [
    [left, y, z],
    [right, y, z]
  ];
  const under = 0.09;
  return {
    tile: createTiles(),
    ridge: [
      pole([left, RIDGE.y + 0.03, RIDGE.z], [right, RIDGE.y + 0.03, RIDGE.z], 0.11),
      loft([across(6.9, BACK), across(RIDGE.y, RIDGE.z)])
    ],
    board: [
      // Seen between the tiles.
      loft([across(RIDGE.y - 0.03, RIDGE.z), across(EAVE.y - 0.03, EAVE.z)]),
      loft([across(EAVE.y - under, EAVE.z), across(RIDGE.y - under, RIDGE.z)]),
      box(right - left, 0.13, 0.03, (left + right) / 2, EAVE.y - 0.05, EAVE.z - 0.02)
    ],
    beam: Array.from({ length: Math.floor((right - left) / spacing) }, (_, i) =>
      new THREE.BoxGeometry(0.06, 0.09, 2.3)
        .rotateX(-Math.atan(slope))
        .translate(
          left + (i + 0.5) * spacing,
          EAVE.y - 0.14 + slope * (middle - EAVE.z),
          middle
        )
    )
  };
}

// A green sheet tied to the rail, which hangs in folds.
function createSheet() {
  const { z, top } = RAIL;
  const folds = 60;
  const createRow = (y, blow, back = 0) =>
    Array.from({ length: folds + 1 }, (_, i) => {
      const fold = 0.5 + 0.5 * Math.sin(i * 1.05 + 1.3 * Math.sin(i * 0.31));
      return [
        -6.8 + (3.4 * i) / folds,
        // It sags between the places where it is tied.
        y - 0.07 * Math.abs(Math.sin(i * 0.26)) * (y > 4.6 ? 1 : 0.6),
        z + 0.05 + blow * fold - back
      ];
    });
  const rows = [
    [top + 0.06, 0.03],
    [4.85, 0.1],
    [4.4, 0.13]
  ];
  return [
    shade(loft(rows.map((row) => createRow(...row))), ({ z: at }) =>
      Math.min(1.1, 0.55 + (at - z - 0.05) * 5)
    ),
    loft([...rows].reverse().map((row) => createRow(...row, 0.008)))
  ];
}

// Posts and rails with the sheet on a part of them.
function createGallery() {
  const { z, bottom, top, right } = RAIL;
  const sticks = Math.round((right - LEFT) / 0.16);
  const middle = (right + LEFT) / 2;
  return {
    post: [
      ...POSTS.map((x) =>
        box(0.11, EAVE.y - BAND.top, 0.11, x, (EAVE.y + BAND.top) / 2, z)
      ),
      ...POSTS.flatMap((x) =>
        [-1, 1].map((side) =>
          pole([x, EAVE.y - 0.5, z], [x + side * 0.38, EAVE.y - 0.1, z], 0.03)
        )
      ),
      box(right - LEFT, 0.12, 0.1, middle, EAVE.y - 0.1, z)
    ],
    wood: [
      ...[bottom, top].map((y) => box(right - LEFT, 0.06, 0.07, middle, y, z)),
      ...Array.from({ length: sticks }, (_, i) =>
        box(0.03, top - bottom, 0.03, LEFT + (i + 0.5) * 0.16, (top + bottom) / 2, z)
      )
    ],
    sheet: createSheet()
  };
}

// The corrugated sheets on top of the sign box, which stick out over it, and the floor of the gallery behind them.
function createSignRoof() {
  const count = 240;
  const createRow = (y, outset) =>
    Array.from({ length: count + 1 }, (_, i) => {
      const { x, z } = getPlace((i / count) * FRONT_LENGTH, outset);
      return [x, y + (i % 2 === 0 ? 0.016 : -0.016), z];
    });
  const top = loft([createRow(4.34, -0.55), createRow(4.19, 0.78)]);
  const right = 0.5;
  return {
    tin: [
      // Some sheets are newer than others.
      shade(top, ({ x, z }) => 0.75 + 0.3 * Math.sin(Math.floor((x - z) / 0.9) * 2.4)),
      loft([createRow(4.178, 0.78), createRow(4.25, 0.1)])
    ],
    board: [
      loft([
        [
          [LEFT, FLOOR, WALL.z],
          [right, FLOOR, WALL.z]
        ],
        [
          [LEFT, FLOOR - 0.02, -0.5],
          [right, FLOOR - 0.02, -0.5]
        ]
      ])
    ],
    // Closes the box behind the sheets.
    hole: [
      createStrip([
        { y: 4.3, outset: 0.4 },
        { y: BAND.top - 0.02, outset: 0.4 }
      ])
    ]
  };
}

// The wing upstairs with its roofs, and the plain walls to the neighbours. In two lists as from createTower.
export function createWing() {
  const windows = WINDOWS.map(({ x, open }) =>
    placePart(
      createWindow({ width: LIT_WINDOW.width, height: LIT_WINDOW.height, open }),
      (shape) => shape.translate(x, LIT_WINDOW.y, WALL.z)
    )
  );
  const right = CORNER.x + 3.72;
  return {
    stucco: [
      {
        plaster: [
          createWall(),
          createGable(),
          box(0.12, BAND.top, -BACK - 0.05, LEFT + 0.05, BAND.top / 2, BACK / 2 - 0.05),
          box(right - LEFT, 6.9, 0.12, (right + LEFT) / 2, 3.45, BACK)
        ],
        trim: windows.flatMap(({ trim }) => trim)
      }
    ],
    fittings: [
      ...windows.map((part) => ({ ...part, trim: [] })),
      createRoof(),
      createGallery(),
      createSignRoof()
    ]
  };
}
