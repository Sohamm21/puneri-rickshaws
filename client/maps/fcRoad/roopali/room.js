import * as THREE from 'three';
import { box } from '../../../geometry.js';
import { createDiningTables } from '../../../world/street/litRooms/diningTables.js';
import {
  createDayShare,
  createLampLight
} from '../../../world/street/litRooms/lampLight.js';
import {
  AT_COUNTER,
  CARRYING,
  CLERK,
  createRoomPerson,
  EATING,
  GIRL,
  KAKU,
  LEANING_BACK,
  STUDENT,
  WOMAN
} from '../../../world/street/litRooms/roomPeople.js';
import {
  createGrid,
  createRoomWalls
} from '../../../world/street/litRooms/roomShapes.js';
import { pole } from '../../../world/street/pole.js';

// The dining hall of Roopali in the metres of roopali.js: open to the road at z = 3, with a low ceiling between beams.
export const FLOOR = 0.16;
export const HALL = { left: -4.82, right: 4.82, back: 0.32, front: 3, ceiling: 3.05 };
const DADO_TOP = 1.2;
// The tables outside, each below its umbrella.
export const UMBRELLAS = [-3.4, 1.75, 4.1];
export const UMBRELLA_Z = 5.3;
const YELLOW = [1, 0.74, 0.42];
const WHITE = [1, 0.86, 0.66];
const COUNTER = { from: -1.75, to: 0.25, z: 0.95, top: 1.1 };

const GLOBES = [-3.6, -1.2, 1.2, 3.6].map((x) => ({ x, y: 2.86, z: 1.65 }));
const WALL_LAMPS = [-3.1, 1.35, 4.35].map((x) => ({ x, y: 2.15, z: 0.46 }));
// Below the eave, and below each umbrella.
export const EAVE_LAMPS = [-3.3, -0.7, 2.75].map((x) => ({ x, y: 2.72, z: 3.75 }));
export const TABLE_LAMPS = UMBRELLAS.map((x) => ({ x: x + 0.08, y: 2.18, z: 5.36 }));
// Spotlights that shine up at the name.
export const SPOTS = [-3, -1.15, 1.15, 3].map((x) => ({ x, y: 3.68, z: 3.95 }));

const withPower = (lamps, power, colour) =>
  lamps.map((lamp) => ({ ...lamp, colour, power }));

export const ROOPALI_LIGHT = {
  getLampLight: createLampLight([
    ...withPower(GLOBES, 1.1, YELLOW),
    ...withPower(WALL_LAMPS, 0.28, YELLOW),
    ...withPower(EAVE_LAMPS, 0.6, WHITE),
    ...withPower(TABLE_LAMPS, 0.42, YELLOW),
    ...withPower(SPOTS, 0.6, WHITE),
    // At the board inside the rings.
    { x: 0, y: 6, z: 3.5, colour: WHITE, power: 0.28 }
  ]),
  getDayShare: createDayShare(({ z }) => HALL.front - z, { reach: 1.7, least: 0.28 })
};

const guest = (turn, kind, shirt, pose = EATING) => ({ turn, kind, shirt, pose });

const HALL_TABLES = [
  {
    x: -3.55,
    z: 1.65,
    chairs: [1, 3],
    guests: [guest(1, CLERK, 0xb7ab8d), guest(3, GIRL, 0x85443f)]
  },
  {
    x: 1.6,
    z: 1.55,
    chairs: [1, 3],
    guests: [guest(1, STUDENT, 0x56658a), guest(3, KAKU, 0x5e6b3c)]
  },
  { x: 3.6, z: 1.55, chairs: [1, 3], guests: [guest(3, CLERK, 0x9aa4a8, LEANING_BACK)] }
];
const OUTSIDE_TABLES = UMBRELLAS.map((x, i) => ({
  x,
  z: UMBRELLA_Z,
  chairs: [1, 3],
  look: i % 2 === 0 ? 'chairWhite' : 'chairBeige',
  guests: [
    [guest(1, STUDENT, 0x6a7f6c, LEANING_BACK), guest(3, STUDENT, 0xc0b9a8)],
    [guest(3, WOMAN, 0x74506a)],
    [guest(1, CLERK, 0x4f6478, LEANING_BACK)]
  ][i]
}));
const STAFF = [
  { x: -0.75, z: 0.56, yaw: Math.PI, kind: CLERK, shirt: 0xd8d2c2, pose: AT_COUNTER },
  { x: -1.25, z: 2.3, yaw: 1.2, kind: STUDENT, shirt: 0xcfc8b6, pose: CARRYING }
];

// Something flat on the wall at the back, `width` wide with its middle at (x, y).
const hang = (width, height, x, y) =>
  new THREE.PlaneGeometry(width, height).translate(x, y, HALL.back + 0.03);

// A round lamp of milk glass at { x, y, z } with a small holder above it.
export const createGlobe = ({ x, y, z }, radius) => ({
  bulb: [new THREE.SphereGeometry(radius, 8, 6).translate(x, y, z)],
  darkWood: [
    new THREE.CylinderGeometry(radius * 0.5, radius * 0.7, 0.07, 6, 1, true).translate(
      x,
      y + radius + 0.02,
      z
    )
  ]
});

// Floor, walls and ceiling with its beams, which can be seen from far away as well.
export function createHallShell() {
  const { left, right, back, front, ceiling } = HALL;
  const width = right - left;
  const walls = createRoomWalls({ ...HALL, floor: FLOOR, dado: DADO_TOP });
  return [
    {
      stone: [walls.floor],
      ceiling: [walls.ceiling],
      creamWall: walls.walls,
      darkGranite: walls.dado,
      brownWood: [
        ...[0.7, 2.6].map((z) => box(width, 0.13, 0.13, 0, ceiling - 0.05, z)),
        ...[-4.4, -2.4, 0, 2.4, 4.4].map((x) =>
          box(0.13, 0.13, front - back, x, ceiling - 0.06, (front + back) / 2)
        ),
        box(width, 0.07, 0.06, 0, DADO_TOP, back + 0.02)
      ],
      view: [-4, 2.3].map((x) => hang(0.86, 0.45, x, 1.95)),
      photoOne: [hang(0.42, 0.54, -2.3, 1.95), hang(0.42, 0.54, 3.35, 1.95)],
      photoTwo: [hang(0.42, 0.54, 0.65, 1.95)],
      dishes: [hang(1.1, 0.55, -1.32, 2.2)],
      shelf: [hang(1.15, 0.6, -0.15, 2.1)],
      clock: [new THREE.CircleGeometry(0.17, 18).translate(-0.15, 2.62, back + 0.04)]
    },
    ...GLOBES.map((lamp) => createGlobe(lamp, 0.13)),
    ...WALL_LAMPS.map((lamp) => createGlobe(lamp, 0.07))
  ];
}

// The counter opposite the door, and an iron post on each side of the aisle.
function createCounter() {
  const { from, to, z, top } = COUNTER;
  const middle = (from + to) / 2;
  const width = to - from;
  return {
    darkGranite: [box(width, top - FLOOR, 0.4, middle, (top + FLOOR) / 2, z)],
    marble: [box(width + 0.06, 0.04, 0.5, middle, top + 0.01, z)],
    darkWood: [box(0.32, 0.22, 0.28, from + 0.45, top + 0.13, z)],
    jar: [1.25, 1.45, 1.65].map((x) =>
      new THREE.CylinderGeometry(0.07, 0.08, 0.2, 9).translate(from + x, top + 0.13, z)
    )
  };
}

// The big fan on a stand that blows over the tables.
function createStandFan(x, z) {
  const y = 1.75;
  return {
    steel: [
      new THREE.TorusGeometry(0.27, 0.01, 4, 16).translate(x, y, z + 0.05),
      new THREE.TorusGeometry(0.17, 0.006, 4, 14).translate(x, y, z + 0.08),
      ...[0, 1, 2, 3].map((i) =>
        box(0.54, 0.008, 0.008, 0, 0, 0)
          .rotateZ((i * Math.PI) / 4)
          .translate(x, y, z + 0.08)
      ),
      pole([x, FLOOR, z], [x, y - 0.27, z], 0.018)
    ],
    fan: [0, 1, 2].map((i) =>
      box(0.13, 0.2, 0.012, 0, 0.13, 0)
        .rotateY(0.35)
        .rotateZ((i * Math.PI * 2) / 3)
        .translate(x, y, z)
    ),
    darkWood: [
      new THREE.CylinderGeometry(0.17, 0.19, 0.04, 12).translate(x, FLOOR + 0.02, z)
    ]
  };
}

// Tables, counter and guests in the hall and outside, for whoever is close enough to see them.
export function createHallInside() {
  return [
    ...createDiningTables(HALL_TABLES, {
      floor: FLOOR,
      table: {
        width: 0.72,
        depth: 1.05,
        top: 0.76,
        look: 'darkGranite',
        leg: 'darkWood'
      },
      chair: { frame: 'brownWood', seat: 'brownWood' }
    }),
    ...OUTSIDE_TABLES.flatMap((spot) =>
      createDiningTables([spot], {
        floor: FLOOR,
        table: { width: 0.8, depth: 0.8, top: 0.74, look: 'bench', leg: 'steel' },
        chair: { frame: spot.look, seat: spot.look }
      })
    ),
    createCounter(),
    createStandFan(-1.95, 1.2),
    { person: STAFF.map((person) => createRoomPerson(person, FLOOR)) }
  ];
}

// The raised floor in front of the hall, down to the footpath.
export function createTerrace(halfWidth, depth) {
  const width = halfWidth * 2;
  return {
    stone: [
      createGrid({ width, height: depth, size: 0.5 }, (across, up) => [
        across - halfWidth,
        FLOOR - 0.002,
        HALL.front + depth - up
      ])
    ],
    beige: [box(width, FLOOR, 0.04, 0, FLOOR / 2, HALL.front + depth - 0.02)]
  };
}
