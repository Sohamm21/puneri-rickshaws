import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { chooseScan } from '../../world/scans.js';
import { createSignFace } from '../../world/street/landmarkParts.js';
import { HEIGHTS } from '../../world/street/heights.js';

const COLOURS = {
  ochre: 0xb08f3c,
  edge: 0x8d7230,
  cream: 0xd8d2bf,
  granite: 0x24262a,
  shade: 0x1b1a18,
  terracotta: 0xb4552f,
  blue: 0x2f6fa8,
  lawn: 0x4d5c33,
  drive: 0x4f4b45,
  kerb: 0x9a958a,
  bulb: 0xffd9a0
};
// The long hall across the end of the forecourt, from its open ground floor to its roof. `x` is its middle,
// seen from the gate.
const HALL = { x: 9, width: 48, front: -68, depth: 32, floor: 3.8, top: 11 };
const WINDOWS = { bottom: 8.7, top: 9.9 };
// The higher part over the stage.
const STAGE = { width: 26, depth: 15, top: 15.5 };
// The part over the drive, straight behind the gate.
const PORCH = { width: 17, front: -59, top: 10.2 };
const JALI = { x: -5.8, width: 2.4, bottom: 4.7, top: 9.4, columns: 5, rows: 10 };
const DRIVE_WIDTH = 9;
const NAME_COLOUR = '#4a1f17';
// The relief on the wall, as [x, y, width, height] in the middle of the hall, in blue or terracotta.
const RELIEF = {
  terracotta: [
    [-9, 6.4, 7, 0.7],
    [-6, 5.8, 5, 0.6],
    [1, 6.9, 6, 0.6],
    [5, 5.9, 7, 0.7],
    [10, 6.6, 6, 0.6],
    [13, 7.2, 3, 0.5]
  ],
  blue: [
    [-7, 7.1, 2.4, 0.9],
    [-2, 6.3, 2.6, 1.4],
    [3, 6.4, 1.6, 1.6],
    [8, 7.3, 2, 0.8],
    [11, 5.8, 1.8, 0.8]
  ]
};

// A flat piece of ground between two places in front of the hall.
function layGround(width, from, to, x, y) {
  return new THREE.PlaneGeometry(width, from - to)
    .rotateX(-Math.PI / 2)
    .translate(x, y, (from + to) / 2);
}

// The hall: a closed upper floor on dark columns, with a strip of windows and the stage behind it.
function createHall() {
  const { x, width, front, depth, floor, top } = HALL;
  const middle = front - depth / 2;
  const upper = (from, to) => box(width, to - from, depth, x, (from + to) / 2, middle);
  const posts = Array.from({ length: 9 }, (_, i) => x + (i / 8 - 0.5) * (width - 1.2));
  return {
    ochre: [
      upper(floor, WINDOWS.bottom),
      upper(WINDOWS.top, top),
      ...posts.map((postX) =>
        box(0.5, WINDOWS.top - WINDOWS.bottom, 0.5, postX, 9.3, front - 0.3)
      )
    ],
    edge: [box(width + 0.4, 0.25, depth + 0.4, x, top + 0.1, middle)],
    shade: [
      box(width - 1, WINDOWS.top - WINDOWS.bottom, depth - 1.6, x, 9.3, middle),
      box(width - 1, floor, depth - 7, x, floor / 2, middle - 3)
    ],
    granite: posts.map((postX) => box(0.7, floor, 0.7, postX, floor / 2, front - 0.6)),
    cream: [
      box(STAGE.width, STAGE.top - top, STAGE.depth, x, (STAGE.top + top) / 2, middle - 6)
    ],
    bulb: posts
      .slice(1)
      .map((postX) => box(1.6, 0.08, 0.3, postX - 3, floor - 0.06, front - 2)),
    ...Object.fromEntries(
      Object.entries(RELIEF).map(([colour, blocks]) => [
        colour,
        blocks.map(([blockX, y, blockWidth, height]) =>
          box(blockWidth, height, 0.24, x + 7 + blockX, y, front + 0.08)
        )
      ])
    )
  };
}

// The pierced screen in the wall of the porch: a dark opening behind a grid.
function createJali() {
  const { x, width, bottom, top, columns, rows } = JALI;
  const front = PORCH.front + 0.06;
  const [middle, height] = [(bottom + top) / 2, top - bottom];
  return {
    shade: [box(width, height, 0.08, x, middle, PORCH.front)],
    cream: [
      ...Array.from({ length: columns + 1 }, (_, i) =>
        box(0.14, height, 0.12, x + (i / columns - 0.5) * width, middle, front)
      ),
      ...Array.from({ length: rows + 1 }, (_, i) =>
        box(width, 0.14, 0.12, x, bottom + (i / rows) * height, front)
      )
    ]
  };
}

// The part of the upper floor that reaches out over the drive, on granite columns.
function createPorch() {
  const depth = PORCH.front - HALL.front;
  const middle = PORCH.front - depth / 2;
  const { width, top } = PORCH;
  return {
    ochre: [box(width, top - HALL.floor, depth, 0, (top + HALL.floor) / 2, middle)],
    edge: [box(width + 0.3, 0.25, depth + 0.3, 0, top + 0.1, middle)],
    granite: [-1, 1].flatMap((side) =>
      [-1, -5].map((z) =>
        box(1.1, HALL.floor, 1.1, side * (width / 2 - 1), HALL.floor / 2, PORCH.front + z)
      )
    ),
    bulb: [-4, 0, 4].map((x) =>
      box(1.4, 0.08, 0.5, x, HALL.floor - 0.06, PORCH.front - 2)
    )
  };
}

// The drive from the gate to the porch, with lawns beside it.
function createForecourt() {
  const lawnFrom = -6;
  const lawnTo = PORCH.front + 3;
  const lawn = (width, x) => layGround(width, lawnFrom, lawnTo, x, HEIGHTS.road);
  const kerb = (x) => box(0.2, 0.18, lawnFrom - lawnTo, x, 0.09, (lawnFrom + lawnTo) / 2);
  const edge = DRIVE_WIDTH / 2;
  return {
    drive: [layGround(56, 0.2, HALL.front - 2, 9, HEIGHTS.joinedLane - 0.007)],
    lawn: [lawn(12, -edge - 6.2), lawn(27, edge + 13.7)],
    kerb: [kerb(-edge - 0.1), kerb(edge + 0.1)]
  };
}

// The name on the porch in raised letters, and a second time on the roof.
function createNames() {
  const { front } = PORCH;
  const porch = createSignFace({
    outline: [
      [-4.2, 5],
      [8, 5],
      [8, 9.2],
      [-4.2, 9.2]
    ],
    z: front + 0.05,
    background: '#b08f3c',
    pixelsPerMetre: 70,
    words: [
      { text: 'बालगंधर्व रंगमंदिर', x: 1.9, y: 7.7, size: 1.45, colour: NAME_COLOUR },
      { text: 'Balgandharva Rangmandir', x: 1.9, y: 5.9, size: 0.75, colour: NAME_COLOUR }
    ]
  });
  const roof = createSignFace({
    outline: [
      [11, HALL.top + 0.2],
      [31, HALL.top + 0.2],
      [31, HALL.top + 3],
      [11, HALL.top + 3]
    ],
    z: HALL.front - 0.5,
    background: 'rgba(0, 0, 0, 0)',
    pixelsPerMetre: 50,
    words: [
      { text: 'बालगंधर्व रंगमंदिर', x: 21, y: HALL.top + 1.5, size: 2, colour: '#7a2018' }
    ]
  });
  // Letters that stand free, with the sky between them.
  roof.material.alphaTest = 0.5;
  roof.material.side = THREE.DoubleSide;
  return [porch, roof];
}

// Balgandharva Rangmandir, modelled on photos of the real theatre: ochre walls over a dark open ground floor,
// a pierced screen, a coloured relief and the name on the wall and on the roof. The origin is the middle of
// its gate, and its front looks along z.
export function createBalgandharva() {
  const theatre = mergeColoured(COLOURS, [
    createForecourt(),
    createHall(),
    createPorch(),
    createJali()
  ]);
  theatre.children.forEach(({ material }) => chooseScan(material, 'plaster'));
  return theatre.add(...createNames());
}
