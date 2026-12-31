import * as THREE from 'three';
import { box } from '../../../geometry.js';
import { createDiningTables } from '../../../world/street/litRooms/diningTables.js';
import {
  createDayShare,
  createParted
} from '../../../world/street/litRooms/lampLight.js';
import {
  AT_COUNTER,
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
  createPendant,
  createRoomWalls
} from '../../../world/street/litRooms/roomShapes.js';

// The bright shop of Haldiram's in the metres of haldirams.js: one high room behind the glass front at z = 5.2.
export const FLOOR = 0.12;
const ROOM = { left: -4.88, right: 4.88, back: 0.32, front: 5.2, ceiling: 3.86 };
const WHITE = [1, 0.9, 0.74];
const WARM = [1, 0.76, 0.46];
const COUNTER = { from: -4.6, to: 3.1, z: 2.05, depth: 0.62, top: 1.24 };
const FRONT = 5.4;

const CEILING_LAMPS = [-3.9, -1.3, 1.3, 3.9].flatMap((x) =>
  [1.3, 2.9, 4.4].map((z) => ({ x, y: ROOM.ceiling, z }))
);
// Black shades on cords behind the windows.
const PENDANTS = [-3.6, -2.95, -2.3, 2.3, 2.95, 3.6].map((x, i) => ({
  x,
  y: ROOM.ceiling,
  z: 4.7,
  drop: 1.95 + (i % 3 === 1 ? 0.2 : 0)
}));
// Below the canopy, beside the door, and the strip that shines down on the name.
export const CANOPY_LAMPS = [-1.2, 0, 1.2].map((x) => ({ x, y: 2.785, z: 6 }));
export const DOOR_LAMPS = [-1.4, 1.4].map((x) => ({ x, y: 1.85, z: FRONT + 0.15 }));
export const STRIP = { halfWidth: 4.7, y: 5.4, z: 5.72 };

const withPower = (lamps, power, colour) =>
  lamps.map((lamp) => ({ ...lamp, colour, power }));

// What falls out of the windows counts as lamps in front of them.
export const HALDIRAMS_LIGHT = {
  getLampLight: createParted(
    [
      ...withPower(CEILING_LAMPS, 1.1, WHITE),
      ...PENDANTS.map(({ x, y, z, drop }) => ({
        x,
        y: y - drop - 0.12,
        z,
        colour: WARM,
        power: 0.16
      }))
    ],
    [
      ...withPower(CANOPY_LAMPS, 0.5, WHITE),
      ...DOOR_LAMPS.flatMap((lamp) => [
        { ...lamp, y: lamp.y + 0.22, colour: WARM, power: 0.5 },
        { ...lamp, y: lamp.y - 0.22, colour: WARM, power: 0.5 }
      ]),
      ...[-4, -2, 0, 2, 4].map((x) => ({ ...STRIP, x, colour: WARM, power: 0.42 })),
      ...[-2.95, 2.95].map((x) => ({ x, y: 1.7, z: 5.7, colour: WHITE, power: 0.45 }))
    ],
    5.22
  ),
  getDayShare: createDayShare(({ z }) => ROOM.front - z, {
    reach: 2.4,
    least: 0.34,
    top: 4
  })
};

const guest = (turn, kind, shirt, pose = EATING) => ({ turn, kind, shirt, pose });

// One table behind the window on the right.
const TABLES = [
  {
    x: 3.3,
    z: 3.95,
    chairs: [1, 3],
    guests: [guest(1, GIRL, 0x3f6d72, LEANING_BACK), guest(3, STUDENT, 0xc9bfa6)]
  }
];
const UNIFORM = 0x8f1f2a;
const PEOPLE = [
  { x: -3, z: 1.35, yaw: Math.PI, kind: CLERK, shirt: UNIFORM, pose: STANDING },
  { x: -0.35, z: 1.3, yaw: Math.PI, kind: STUDENT, shirt: UNIFORM, pose: STANDING },
  { x: 2.3, z: 1.35, yaw: Math.PI, kind: GIRL, shirt: UNIFORM, pose: STANDING },
  { x: -2.6, z: 2.95, yaw: 0.25, kind: KAKU, shirt: 0x7a5a2c, pose: AT_COUNTER },
  { x: -3.4, z: 3.05, yaw: -0.2, kind: CLERK, shirt: 0x8898a6, pose: STANDING },
  { x: 0.4, z: 3, yaw: -0.15, kind: WOMAN, shirt: 0x54719a, pose: STANDING }
];

// Something flat that faces the road, `width` wide with its middle at (x, y).
const hang = (width, height, x, y, z = ROOM.back + 0.03) =>
  new THREE.PlaneGeometry(width, height).translate(x, y, z);

// Floor, walls and ceiling with the shelves and the lit boards over the counter, which can be seen from far away as well.
export function createShopShell() {
  const { left, right, back } = ROOM;
  const width = right - left;
  const walls = createRoomWalls({ ...ROOM, floor: FLOOR, dado: 1 });
  return [
    {
      paleTile: [walls.floor],
      ceiling: [walls.ceiling],
      white: [...walls.walls, ...walls.dado],
      packets: [-3.9, -2.25, -0.6].map((x) => hang(1.6, 1.6, x, 1.75, back + 0.12)),
      timber: [
        box(5.1, 0.07, 0.3, -2.25, 2.6, back + 0.15),
        ...[-4.74, -3.08, -1.42, 0.24].map((x) =>
          box(0.05, 1.7, 0.16, x, 1.75, back + 0.09)
        ),
        box(width, 0.62, 0.06, 0, 3.3, back + 0.2)
      ],
      redPaint: [box(width, 0.05, 0.1, 0, 2.96, back + 0.22)],
      litFood: [1.2, 2.4, 3.6].map((x) => hang(1.1, 1.1, x, 2.2, back + 0.06)),
      strip: [box(4.9, 0.03, 0.03, -2.25, 2.55, back + 0.28)]
    },
    ...CEILING_LAMPS.map((lamp) => createDownlight(lamp, 0.11)),
    ...PENDANTS.map(({ drop, ...lamp }) => createPendant(lamp, drop, 'metal'))
  ];
}

// The long glass counter with its trays, on a red foot.
function createCounter() {
  const { from, to, z, depth, top } = COUNTER;
  const pieces = 4;
  const length = (to - from) / pieces;
  const middle = (from + to) / 2;
  const front = z + depth / 2;
  return {
    redPaint: [box(to - from, 0.42, depth, middle, FLOOR + 0.26, z)],
    metal: [
      box(to - from, 0.08, depth - 0.06, middle, FLOOR + 0.04, z),
      ...Array.from({ length: pieces + 1 }, (_, i) =>
        box(0.03, 0.66, 0.03, from + i * length, 0.9, front)
      )
    ],
    sweets: Array.from({ length: pieces }, (_, i) =>
      hang(length, 0.62, from + (i + 0.5) * length, 0.9, front - 0.01)
    ),
    marble: [box(to - from + 0.06, 0.04, depth + 0.06, middle, top, z)],
    white: [box(to - from, 0.62, depth - 0.06, middle, 0.9, z - 0.02)],
    darkWood: [-0.35, 2.3].map((x) => box(0.36, 0.26, 0.05, x, top + 0.2, z - 0.05)),
    steel: [-0.35, 2.3].map((x) => box(0.06, 0.1, 0.06, x, top + 0.05, z - 0.05)),
    packets: [hang(0.7, 0.32, -1.7, top + 0.18, z + 0.1)],
    tray: [box(0.72, 0.34, 0.2, -1.7, top + 0.18, z - 0.01)]
  };
}

// A round stand full of boxes in the middle of the shop.
function createStand(x, z) {
  return {
    white: [new THREE.CylinderGeometry(0.5, 0.42, 0.5, 14).translate(x, FLOOR + 0.25, z)],
    packets: [
      new THREE.CylinderGeometry(0.34, 0.44, 0.75, 14, 1, true).translate(
        x,
        FLOOR + 0.88,
        z
      )
    ],
    timber: [box(0.4, 0.03, 0.4, x, FLOOR + 1.27, z)]
  };
}

// Counter, tables and people, for whoever is close enough to look in.
export function createShopInside() {
  return [
    ...createDiningTables(TABLES, {
      floor: FLOOR,
      table: { width: 0.74, depth: 0.95, top: 0.75, look: 'laminate', leg: 'metal' },
      chair: { frame: 'metal', seat: 'redPaint' }
    }),
    createCounter(),
    createStand(-1.75, 4.1),
    { person: PEOPLE.map((person) => createRoomPerson(person, FLOOR)) }
  ];
}
