import * as THREE from 'three';
import { box } from '../../../geometry.js';
import { createDiningTables } from '../../../world/street/litRooms/diningTables.js';
import {
  createDayShare,
  createParted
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
  STANDING,
  STUDENT,
  WOMAN
} from '../../../world/street/litRooms/roomPeople.js';
import {
  createDownlight,
  createRoomWalls
} from '../../../world/street/litRooms/roomShapes.js';

// The room of Vaishali behind its front wall at z = 0, in the metres of vaishali.js.
export const FLOOR = 0.125;
export const ROOM = { left: -6.78, right: 6.78, back: -5, front: -0.12, ceiling: 2.95 };
const DADO_TOP = 1.15;
const WARM = [1, 0.8, 0.54];
const COUNTER = { from: -5.3, to: -2.3, z: -3.7, top: 1.12 };

const CEILING_LAMPS = [-5.4, -3.4, -1.2, 1, 3.2, 5.4].flatMap((x) =>
  [-1.3, -3.6].map((z) => ({ x, y: ROOM.ceiling, z }))
);
// Two under the porch, and small ones on the wall and under the eave.
export const PORCH_LAMPS = [-4.55, -2.25].map((x) => ({ x, y: 2.82, z: 0.75 }));
export const WALL_LAMPS = [
  { x: -0.12, y: 2.15, z: 0.17 },
  { x: 6.8, y: 2.15, z: 0.17 }
];
export const EAVE_LAMPS = [2, 5].map((x) => ({ x, y: 2.93, z: 0.85 }));

const withPower = (lamps, power) =>
  lamps.map((lamp) => ({ ...lamp, colour: WARM, power }));

// The light inside and in front of the wall. What falls out of the door and the windows counts as lamps in them.
export const VAISHALI_LIGHT = {
  getLampLight: createParted(
    withPower(CEILING_LAMPS, 1.25),
    [
      ...withPower(PORCH_LAMPS, 0.9),
      ...withPower(WALL_LAMPS, 0.3),
      ...withPower(EAVE_LAMPS, 0.55),
      ...withPower([{ x: -3.4, y: 1.5, z: 0.3 }], 0.5)
    ],
    -0.03
  ),
  getDayShare: createDayShare(({ z }) => -z, { reach: 1.9, least: 0.26 })
};

const guest = (turn, kind, shirt, pose = EATING) => ({ turn, kind, shirt, pose });

const TABLES = [
  {
    x: 1.15,
    z: -1.15,
    chairs: [1, 3],
    guests: [guest(1, WOMAN, 0x9a4a52), guest(3, CLERK, 0x8fa0ad, LEANING_BACK)]
  },
  { x: 3.05, z: -1.15, chairs: [1, 3], guests: [guest(1, STUDENT, 0x51624e)] },
  {
    x: 5,
    z: -1.15,
    chairs: [1, 3],
    guests: [guest(1, KAKU, 0x6d3f63), guest(3, STUDENT, 0xc2b694)]
  },
  { x: 2.1, z: -3.1, chairs: [1, 2, 3], guests: [guest(3, GIRL, 0x3e6b70)] },
  {
    x: 4.3,
    z: -3.1,
    chairs: [1, 2, 3],
    guests: [guest(1, CLERK, 0xb9a88a), guest(2, STUDENT, 0x7a3a34, LEANING_BACK)]
  },
  { x: -0.85, z: -2.6, chairs: [0, 1, 2], guests: [guest(2, WOMAN, 0x47587a)] }
];

const STAFF = [
  { x: -3.3, z: -4.35, yaw: Math.PI, kind: CLERK, shirt: 0xd2ccbc, pose: AT_COUNTER },
  { x: -4.5, z: -1.5, yaw: 2.4, kind: STUDENT, shirt: 0xb9b4a6, pose: CARRYING },
  // Somebody who asks for a table.
  { x: -3, z: -2.95, yaw: 0.2, kind: WOMAN, shirt: 0x2f6a5a, pose: STANDING }
];

// Something flat on the wall at the back, `width` wide with its middle at (x, y).
const hang = (width, height, x, y) =>
  new THREE.PlaneGeometry(width, height).translate(x, y, ROOM.back + 0.03);

// Floor, walls and ceiling, which can be seen from far away as well.
export function createVaishaliShell() {
  const { left, right, back, ceiling } = ROOM;
  const walls = createRoomWalls({ ...ROOM, floor: FLOOR, dado: DADO_TOP });
  return [
    {
      paleTile: [walls.floor],
      ceiling: [walls.ceiling],
      paleWall: walls.walls,
      dado: walls.dado,
      darkWood: [
        box(right - left, 0.06, 0.05, (left + right) / 2, DADO_TOP, back + 0.02),
        ...[-2, 2.4].map((x) => box(0.2, 0.14, 4.8, x, ceiling - 0.06, -2.5))
      ],
      litFood: [hang(1.5, 0.95, -4.6, 2.15), hang(1.5, 0.95, -2.95, 2.15)],
      view: [0.4, 3.4, 5.6].map((x) => hang(1.05, 0.55, x, 2.05)),
      clock: [new THREE.CircleGeometry(0.2, 18).translate(-1.2, 2.3, back + 0.04)]
    },
    ...CEILING_LAMPS.map((lamp) => createDownlight(lamp, 0.12))
  ];
}

// The counter with the till opposite the door.
function createCounter() {
  const { from, to, z, top } = COUNTER;
  const middle = (from + to) / 2;
  const width = to - from;
  return {
    frame: [box(width, top - FLOOR, 0.5, middle, (top + FLOOR) / 2, z)],
    marble: [box(width + 0.08, 0.04, 0.6, middle, top + 0.01, z)],
    darkWood: [box(0.34, 0.24, 0.3, from + 2.05, top + 0.14, z)],
    jar: [0.3, 0.5, 0.7].map((x) =>
      new THREE.CylinderGeometry(0.07, 0.08, 0.22, 9).translate(from + x, top + 0.14, z)
    ),
    lid: [0.3, 0.5, 0.7].map((x) =>
      new THREE.CylinderGeometry(0.072, 0.072, 0.03, 9).translate(from + x, top + 0.26, z)
    )
  };
}

// Tables, counter and people, for whoever is close enough to look in.
export function createVaishaliInside() {
  return [
    ...createDiningTables(TABLES, {
      floor: FLOOR,
      table: { width: 0.72, depth: 1.15, top: 0.76, look: 'laminate', leg: 'darkWood' },
      chair: { frame: 'darkWood', seat: 'bench' }
    }),
    createCounter(),
    { person: STAFF.map((person) => createRoomPerson(person, FLOOR)) }
  ];
}
