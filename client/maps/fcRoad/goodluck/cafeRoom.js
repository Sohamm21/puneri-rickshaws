import * as THREE from 'three';
import { box } from '../../../geometry.js';
import { getChairPlace } from '../../../world/street/litRooms/roomPeople.js';
import { createGrid } from '../../../world/street/litRooms/roomShapes.js';
import { pole } from '../../../world/street/pole.js';
import { TUBES } from './cafeLight.js';
import { FLOOR, getOutset, getPlace, placeOnFront } from './frontLine.js';

const CEILING = 3;
const ROOM = { left: -6.88, right: 6.3, back: -5.8, front: 0 };
const DADO_TOP = 1.38;
// The inside begins this far behind the front.
const EDGE = -0.55;
export const TABLES = [
  { x: -5.75, z: -1.75, chairs: [0, 1, 2] },
  { x: -5.75, z: -3.95, chairs: [0, 1, 2, 3] },
  { x: -3.05, z: -2.05, chairs: [1, 2, 3] },
  { x: -3.05, z: -4.35, chairs: [0, 1, 3] },
  { x: 0.7, z: -1.95, chairs: [0, 1, 3] },
  { x: 3.2, z: -2.35, chairs: [0, 1, 2, 3] },
  { x: 5, z: -3.9, chairs: [0, 2, 3] }
];
const COUNTER = { from: -0.6, to: 3.4, z: -4.55, top: 1.06 };
// Where people on the footpath are served, along the front.
export const STREET_COUNTERS = [1.82, 13.5];

// Something flat on the wall at the back, `width` wide with its middle at (x, y).
const hang = (width, height, x, y, lift = 0.03) =>
  new THREE.PlaneGeometry(width, height).translate(x, y, ROOM.back + lift);

// Floor, walls and ceiling with what is painted or hangs on them. Can be seen from far away as well.
export function createShell() {
  const { left, right, back } = ROOM;
  const width = 14;
  const depth = 6;
  const isOutside = (corners) => corners.some(([x, , z]) => getOutset(x, z) > EDGE);
  const wall = (bottom, top, size) => [
    createGrid({ width: right - left, height: top - bottom, size }, (across, up) => [
      left + across,
      bottom + up,
      back
    ]),
    createGrid({ width: -back, height: top - bottom, size }, (across, up) => [
      left,
      bottom + up,
      -across
    ])
  ];
  return {
    floor: [
      createGrid(
        { width, height: depth, size: 0.5 },
        (across, up) => [-width / 2 + across, FLOOR - 0.004, -up],
        isOutside
      )
    ],
    ceiling: [
      createGrid(
        { width, height: depth, size: 1 },
        (across, up) => [-width / 2 + across, CEILING, up - depth],
        (corners) => corners.some(([x, , z]) => getOutset(x, z) > -0.2)
      )
    ],
    dado: wall(FLOOR, DADO_TOP, 0.75),
    cream: wall(DADO_TOP, CEILING, 0.8),
    darkWood: [
      box(right - left, 0.07, 0.05, (left + right) / 2, DADO_TOP, back + 0.02),
      box(0.05, 0.07, -back, left + 0.02, DADO_TOP, back / 2),
      ...[-4.4, -1.8, 0.8, 3.4].map((x) => box(0.14, 0.16, 4.9, x, CEILING - 0.07, -3.4))
    ],
    shelf: [hang(4.1, 1.55, 1.4, 2.05, 0.05)],
    menu: [hang(0.95, 1.18, -1.4, 2.12), hang(0.8, 1, 5.1, 2.15)],
    photoOne: [-5.9, -4.1, 4.25]
      .map((x) => hang(0.5, 0.64, x, 2.05))
      .concat(
        [-1.6, -3.9].map((z) =>
          new THREE.PlaneGeometry(0.55, 0.7)
            .rotateY(Math.PI / 2)
            .translate(left + 0.03, 2.05, z)
        )
      ),
    photoTwo: [-5, -3.2].map((x) => hang(0.5, 0.64, x, 2.1)),
    clock: [
      new THREE.CircleGeometry(0.24, 20).translate(-2.4, 2.45, back + 0.04),
      new THREE.CircleGeometry(0.22, 20)
        .rotateY(Math.PI / 2)
        .translate(left + 0.04, 2.4, -2.75)
    ],
    lamp: TUBES.map(({ x, y, z, isAcross }) =>
      isAcross ? box(1.2, 0.045, 0.045, x, y, z) : box(0.045, 0.045, 1.2, x, y, z)
    ),
    marble: TUBES.map(({ x, y, z, isAcross }) =>
      isAcross
        ? box(1.28, 0.05, 0.09, x, y + 0.06, z)
        : box(0.09, 0.05, 1.28, x, y + 0.06, z)
    )
  };
}

// Square table with a stone top on dark legs, laid for tea.
function createTable({ x, z }, number) {
  const half = 0.33;
  const top = FLOOR + 0.76;
  const legs = [-1, 1].flatMap((side) =>
    [-1, 1].map((end) =>
      pole(
        [x + side * half, FLOOR, z + end * half],
        [x + side * half * 0.92, top, z + end * half * 0.92],
        0.024,
        0.03
      )
    )
  );
  const cups = Array.from({ length: 2 + (number % 2) }, (_, i) => {
    const angle = number + i * 2.2;
    return [x + Math.cos(angle) * 0.21, z + Math.sin(angle) * 0.21];
  });
  const round = (radius, height, across, y, along, end = radius) =>
    new THREE.CylinderGeometry(end, radius, height, 7).translate(across, y, along);
  const disc = (radius, across, y, along) =>
    new THREE.CircleGeometry(radius, 7).rotateX(-Math.PI / 2).translate(across, y, along);
  return {
    marble: [box(0.78, 0.03, 0.78, x, top, z)],
    darkWood: [box(0.72, 0.09, 0.72, x, top - 0.06, z), ...legs],
    china: cups.flatMap(([across, along]) => [
      disc(0.068, across, top + 0.021, along),
      round(0.024, 0.055, across, top + 0.05, along, 0.037),
      disc(0.105, x + 0.12, top + 0.019, z - 0.02)
    ]),
    tea: cups.map(([across, along]) => disc(0.032, across, top + 0.079, along)),
    bun: [
      new THREE.SphereGeometry(0.062, 7, 4)
        .scale(1, 0.72, 1)
        .translate(x + 0.12, top + 0.055, z - 0.02)
    ],
    jar: [round(0.032, 0.09, x - 0.06, top + 0.06, z + 0.04)],
    lid: [round(0.034, 0.02, x - 0.06, top + 0.115, z + 0.04)]
  };
}

// Bentwood chair whose back is `turn` quarters round its table.
function createChair(table, turn) {
  const shapes = [
    new THREE.CylinderGeometry(0.2, 0.19, 0.035, 10).translate(0, 0.45, 0),
    ...[-1, 1].flatMap((side) => [
      pole([side * 0.18, 0, -0.17], [side * 0.13, 0.45, -0.13], 0.017),
      pole([side * 0.18, 0, 0.2], [side * 0.15, 0.45, 0.15], 0.017),
      pole([side * 0.15, 0.45, 0.15], [side * 0.17, 0.84, 0.21], 0.017),
      pole([side * 0.055, 0.45, 0.17], [side * 0.06, 0.84, 0.22], 0.011),
      pole([side * 0.17, 0.84, 0.21], [side * 0.09, 0.91, 0.235], 0.02)
    ]),
    pole([-0.09, 0.91, 0.235], [0.09, 0.91, 0.235], 0.02)
  ];
  const place = getChairPlace(table, turn);
  return {
    darkWood: shapes.map((shape) =>
      shape.rotateY(place.yaw).translate(place.x, FLOOR, place.z)
    )
  };
}

// Rows of round buns on trays from (x, z), as shapes around the origin.
function createBuns({ width, depth, columns, rows, y }) {
  return Array.from({ length: columns * rows }, (_, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    return new THREE.SphereGeometry(0.052, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(1, 0.95, 1)
      .rotateY(i)
      .translate(
        ((column + 0.5) / columns - 0.5) * width,
        y,
        ((row + 0.5) / rows - 0.5) * depth
      );
  });
}

// The long counter inside with a till, jars and trays.
function createCounter() {
  const { from, to, z, top } = COUNTER;
  const middle = (from + to) / 2;
  const width = to - from;
  const jars = [0.3, 0.52, 0.74, 2.9, 3.12].map((across) => from + across);
  return {
    wood: Array.from({ length: 5 }, (_, i) =>
      box(
        width / 5 - 0.03,
        top - FLOOR - 0.12,
        0.03,
        from + ((i + 0.5) * width) / 5,
        (top + FLOOR) / 2,
        z + 0.3
      )
    ),
    darkWood: [
      box(width, top - FLOOR, 0.56, middle, (top + FLOOR) / 2, z),
      box(0.34, 0.2, 0.3, from + 1.55, top + 0.12, z)
    ],
    marble: [box(width + 0.1, 0.045, 0.7, middle, top + 0.01, z)],
    jar: jars.map((x) =>
      new THREE.CylinderGeometry(0.075, 0.085, 0.24, 9).translate(x, top + 0.15, z + 0.05)
    ),
    lid: jars.map((x) =>
      new THREE.CylinderGeometry(0.07, 0.07, 0.035, 9).translate(x, top + 0.29, z + 0.05)
    ),
    tray: [box(0.75, 0.02, 0.45, from + 2.3, top + 0.05, z)],
    bun: createBuns({ width: 0.7, depth: 0.4, columns: 6, rows: 3, y: top + 0.06 }).map(
      (bun) => bun.translate(from + 2.3, 0, z)
    )
  };
}

// The counter in an opening, with two tiers of trays under a small board.
function createStreetCounter(along) {
  const place = (geometry) => placeOnFront(geometry, along, -0.42);
  const width = 1.5;
  const tiers = [
    { y: 1.1, z: 0.12, depth: 0.32 },
    { y: 1.36, z: -0.12, depth: 0.26 }
  ];
  const buns = tiers.map(({ y, z, depth }) =>
    createBuns({ width: width - 0.12, depth, columns: 11, rows: 2, y: y + 0.015 }).map(
      (bun) => place(bun.translate(0, 0, z))
    )
  );
  return {
    red: [
      box(width, 0.7, 0.5, 0, FLOOR + 0.35, 0),
      ...[-0.5, 0.5].map((side) => box(0.05, 0.7, 0.03, side * width, FLOOR + 0.35, 0.26))
    ].map(place),
    redField: [-0.37, 0, 0.37].map((x) =>
      place(box(0.32, 0.5, 0.03, x * 1.28, 0.64, 0.25))
    ),
    marble: [place(box(width + 0.08, 0.04, 0.6, 0, 1.0, 0.02))],
    steel: [
      ...tiers.map(({ y, z, depth }) => place(box(width - 0.06, 0.018, depth, 0, y, z))),
      ...[-1, 1].flatMap((side) => [
        place(pole([side * 0.74, 1, 0.28], [side * 0.74, 1.62, 0.02], 0.012)),
        place(pole([side * 0.74, 1, -0.25], [side * 0.74, 1.62, -0.25], 0.012))
      ]),
      place(box(1.5, 0.02, 0.3, 0, 1.62, -0.12))
    ],
    bun: buns[0],
    bunPale: buns[1],
    board: [place(new THREE.PlaneGeometry(1.05, 0.35).translate(0, 2.16, 0.36))],
    darkWood: [place(box(1.09, 0.39, 0.03, 0, 2.16, 0.34))]
  };
}

// Ceiling fan with three blades that stands still.
function createFan(x, z, turn) {
  const y = CEILING - 0.52;
  const blades = [0, 1, 2].map((i) =>
    new THREE.BoxGeometry(0.56, 0.012, 0.13)
      .rotateX(0.16)
      .translate(0.38, 0, 0)
      .rotateY(turn + (i * Math.PI * 2) / 3)
      .translate(x, y, z)
  );
  return {
    fan: [
      ...blades,
      new THREE.CylinderGeometry(0.1, 0.11, 0.12, 10).translate(x, y + 0.02, z),
      pole([x, y + 0.05, z], [x, CEILING, z], 0.015)
    ]
  };
}

// Everything that stands in the room, for whoever is close enough to look in.
export function createFurniture() {
  return [
    ...TABLES.map(createTable),
    ...TABLES.flatMap((table) => table.chairs.map((turn) => createChair(table, turn))),
    createCounter(),
    ...STREET_COUNTERS.map(createStreetCounter),
    createFan(-4.3, -2.9, 0.3),
    createFan(-0.6, -2.9, 1),
    createFan(3.2, -3.7, 0.7),
    // Two iron posts that carry the ceiling.
    { grille: [-1.7, 2.1].map((x) => pole([x, FLOOR, -3.2], [x, CEILING, -3.2], 0.05)) }
  ];
}

// The strip light over each counter that faces the street.
export function createCounterLamps() {
  return {
    lamp: STREET_COUNTERS.map((along) => {
      const { x, z, turn } = getPlace(along, -0.35);
      return box(1.1, 0.04, 0.04, 0, 0, 0).rotateY(turn).translate(x, 2.38, z);
    })
  };
}
