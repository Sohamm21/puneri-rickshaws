import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { createPotPlants } from '../../world/street/landmarkParts.js';
import { getRoomMaterials, mergeLit } from '../../world/street/litRooms/litSurface.js';
import { createDownlight, createGrid } from '../../world/street/litRooms/roomShapes.js';
import { addHalo, createSignLetters } from '../../world/street/litRooms/signLetters.js';
import { createNearbyOnly } from '../../world/street/nearbyOnly.js';
import { pole } from '../../world/street/pole.js';
import {
  CANOPY_LAMPS,
  createShopInside,
  createShopShell,
  DOOR_LAMPS,
  FLOOR,
  HALDIRAMS_LIGHT,
  STRIP
} from './haldirams/room.js';

// Everything here is in metres, seen from the road: x runs to the right along the front, and z
// comes towards the road from the wall of the office building behind.
const SIDES = [-1, 1];
const SEED = 1937;
const HALF_WIDTH = 5;
const FRONT = 5.4;
const FASCIA = { bottom: 3.95, top: 5.5 };
// The timber panel in the middle, and the ribbed metal at both ends.
const CENTRE_HALF_WIDTH = 1.75;
const RIB_FROM = 4.15;
const DOOR = { halfWidth: 1.05, top: 2.45 };
const CANOPY = { y: 2.85, halfWidth: 2, reach: 1.3 };
// Metres from which the counter and people can be seen.
const LOOK_IN = 15;
const LETTER_DEPTH = 0.08;
// The names, in our own sign font, by the middle of their baselines.
const TEXTS = [
  { text: "Haldiram's", x: 0, y: 4.4, size: 0.98 },
  { text: 'हल्दीराम', x: -3.75, y: 4.32, size: 0.42 }
];
const HALO = { colour: [0.34, 0.03, 0.03], reach: 0.45 };

const COLOURS = {
  metal: 0x3a4348,
  metalDark: 0x2a3135,
  planter: 0x55585a,
  orange: 0xe07a12,
  yellow: 0xe9b41c,
  roof: 0x6f6c66
};

// The block itself, with metal edges.
function createBody() {
  return {
    metalDark: [
      ...SIDES.map((side) =>
        box(0.1, FASCIA.top, FRONT, side * (HALF_WIDTH - 0.05), FASCIA.top / 2, FRONT / 2)
      ),
      box(HALF_WIDTH * 2 + 0.2, 0.1, 0.5, 0, FASCIA.top, FRONT),
      box(HALF_WIDTH * 2 + 0.1, 0.07, 0.3, 0, FASCIA.bottom, FRONT)
    ],
    roof: [
      box(HALF_WIDTH * 2, 0.1, FRONT, 0, FASCIA.top - 0.06, FRONT / 2),
      box(HALF_WIDTH * 2, FASCIA.top, 0.2, 0, FASCIA.top / 2, 0.18),
      box(HALF_WIDTH * 2, FASCIA.top - FASCIA.bottom, 0.1, 0, 4.7, FRONT - 0.1)
    ]
  };
}

// Timber boards round the door, with dark grooves between them.
function createTimber() {
  const grooves = Array.from({ length: 9 }, (_, i) => 0.5 + i * 0.4);
  const width = CENTRE_HALF_WIDTH - DOOR.halfWidth;
  const front = FRONT + 0.05;
  const board = (from, wide, bottom, height) =>
    createGrid({ width: wide, height, size: 0.35 }, (across, up) => [
      from + across,
      bottom + up,
      front
    ]);
  const edge = (x, y, wide, height) => box(wide, height, 0.29, x, y, FRONT - 0.1);
  return {
    timber: [
      board(-CENTRE_HALF_WIDTH, width, 0, FASCIA.bottom),
      board(DOOR.halfWidth, width, 0, FASCIA.bottom),
      board(-DOOR.halfWidth, DOOR.halfWidth * 2, DOOR.top, FASCIA.bottom - DOOR.top),
      ...SIDES.map((side) =>
        edge(
          (side * (CENTRE_HALF_WIDTH + DOOR.halfWidth)) / 2,
          FASCIA.bottom / 2,
          width,
          FASCIA.bottom
        )
      ),
      edge(
        0,
        (FASCIA.bottom + DOOR.top) / 2,
        DOOR.halfWidth * 2,
        FASCIA.bottom - DOOR.top
      )
    ],
    groove: grooves.flatMap((y) =>
      y > DOOR.top
        ? [box(CENTRE_HALF_WIDTH * 2, 0.015, 0.01, 0, y, front + 0.004)]
        : SIDES.map((side) =>
            box(
              width,
              0.015,
              0.01,
              (side * (CENTRE_HALF_WIDTH + DOOR.halfWidth)) / 2,
              y,
              front + 0.004
            )
          )
    )
  };
}

// Ribbed metal cladding at both ends of the front.
function createRibs() {
  const width = HALF_WIDTH - RIB_FROM;
  const count = 7;
  return {
    metal: SIDES.flatMap((side) => [
      box(
        width,
        FASCIA.bottom,
        0.16,
        side * (RIB_FROM + width / 2),
        FASCIA.bottom / 2,
        FRONT
      ),
      ...Array.from({ length: count }, (_, i) =>
        box(
          0.05,
          FASCIA.bottom,
          0.06,
          side * (RIB_FROM + ((i + 0.5) * width) / count),
          FASCIA.bottom / 2,
          FRONT + 0.1
        )
      )
    ])
  };
}

// Shop windows on both sides that one can look through, with a red band across.
function createWindows() {
  const width = RIB_FROM - CENTRE_HALF_WIDTH;
  const middle = (RIB_FROM + CENTRE_HALF_WIDTH) / 2;
  const back = FRONT - 0.15;
  const ribs = Array.from({ length: 12 }, (_, i) => (i + 0.5) / 12 - 0.5);
  return {
    redPaint: SIDES.flatMap((side) => [
      box(width, 0.5, 0.05, side * middle, 2.4, back + 0.05),
      ...ribs.map((share) =>
        box(0.04, 0.5, 0.05, side * middle + share * width, 2.4, back + 0.08)
      )
    ]),
    metal: SIDES.flatMap((side) => [
      box(width, 0.06, 0.24, side * middle, 2.12, FRONT - 0.1),
      box(width, 0.06, 0.1, side * middle, 2.68, back + 0.03),
      box(width, 0.12, 0.1, side * middle, FLOOR + 0.06, back + 0.03),
      ...[-1, 0, 1].map((x) =>
        box(
          0.05,
          FASCIA.bottom,
          0.07,
          side * middle + x * (width / 2 - 0.02),
          FASCIA.bottom / 2,
          back + 0.02
        )
      )
    ])
  };
}

// Glass doors that stand open, the flat canopy hanging over them and a red carpet.
function createEntrance() {
  const { halfWidth, top } = DOOR;
  const { y, reach } = CANOPY;
  const width = CANOPY.halfWidth * 2;
  const door = SIDES.flatMap((side) =>
    [
      ...[0.03, 0.97].map((x) => box(0.055, top - 0.1, 0.05, x, top / 2, 0)),
      ...[0.16, top - 0.08].map((height) => box(0.96, 0.08, 0.05, 0.5, height, 0)),
      box(0.03, 0.5, 0.1, 0.9, 1.2, 0)
    ].map((shape) =>
      shape
        .rotateY(side > 0 ? Math.PI - 1.25 : 1.25)
        .translate(side * halfWidth, 0.02, FRONT - 0.22)
    )
  );
  return {
    metal: [
      ...door,
      box(width, 0.1, reach, 0, y, FRONT + reach / 2),
      ...SIDES.map((side) =>
        pole([side * 1.8, 3.9, FRONT + 0.1], [side * 1.8, y, FRONT + reach - 0.1], 0.015)
      )
    ],
    soffit: [
      createGrid(
        { width: width - 0.06, height: reach - 0.06, size: 0.4 },
        (across, up) => [across - width / 2 + 0.03, y - 0.052, FRONT + 0.03 + up]
      )
    ],
    redCarpet: [
      createGrid({ width: HALF_WIDTH * 2, height: 2, size: 0.5 }, (across, up) => [
        across - HALF_WIDTH,
        0.13,
        FRONT + 2 - up
      ])
    ]
  };
}

// The timber band with the names in raised red letters that are lit from inside.
function createNames() {
  const { parts, rooms } = createSignLetters(TEXTS, {
    face: 'redLetter',
    side: 'redLetterSide',
    depth: LETTER_DEPTH,
    place: (shape, x) => shape.translate(x, 0, FRONT + 0.13)
  });
  const face = createGrid(
    { width: HALF_WIDTH * 2 - 0.04, height: FASCIA.top - FASCIA.bottom, size: 0.27 },
    (across, up) => [across - HALF_WIDTH + 0.02, FASCIA.bottom + up, FRONT + 0.11]
  );
  return { ...parts, timber: [addHalo(face, rooms, HALO)] };
}

// The lamps in front: a strip of light over the names, round ones under the canopy, and one on each side of the door
// that shines up and down the boards.
function createFrontLamps() {
  const { halfWidth, y, z } = STRIP;
  const flat = (shape, x, height, depth) => shape.translate(x, height, depth);
  return [
    ...CANOPY_LAMPS.map((lamp) => createDownlight({ ...lamp, y: lamp.y + 0.01 }, 0.09)),
    {
      metal: [
        box(halfWidth * 2 + 0.1, 0.07, 0.09, 0, y + 0.05, z),
        ...[-4.4, -1.5, 1.5, 4.4].map((x) =>
          box(0.03, 0.03, z - FRONT, x, y + 0.05, (z + FRONT) / 2)
        ),
        ...DOOR_LAMPS.map((lamp) =>
          new THREE.CylinderGeometry(0.05, 0.05, 0.24, 10, 1, true).translate(
            lamp.x,
            lamp.y,
            lamp.z
          )
        ),
        ...DOOR_LAMPS.map((lamp) => box(0.05, 0.08, 0.1, lamp.x, lamp.y, lamp.z - 0.06))
      ],
      strip: [box(halfWidth * 2, 0.02, 0.04, 0, y, z)],
      lamp: DOOR_LAMPS.flatMap((lamp) => [
        flat(
          new THREE.CircleGeometry(0.046, 8).rotateX(-Math.PI / 2),
          lamp.x,
          lamp.y + 0.11,
          lamp.z
        ),
        flat(
          new THREE.CircleGeometry(0.046, 8).rotateX(Math.PI / 2),
          lamp.x,
          lamp.y - 0.11,
          lamp.z
        )
      ])
    }
  ];
}

// Marigold garland hung in loops along the edge of the canopy.
function createGarland() {
  const loops = 6;
  const flowers = 9;
  const width = CANOPY.halfWidth * 2;
  const garland = { orange: [], yellow: [] };
  for (let i = 0; i < loops * flowers; i++) {
    const share = (i % flowers) / (flowers - 1);
    const x = -width / 2 + ((Math.floor(i / flowers) + share) * width) / loops;
    const drop = 0.3 * (1 - (share * 2 - 1) ** 2);
    garland[i % 2 === 0 ? 'orange' : 'yellow'].push(
      new THREE.IcosahedronGeometry(0.055, 0).translate(
        x,
        CANOPY.y - 0.02 - drop,
        FRONT + CANOPY.reach + 0.04
      )
    );
  }
  return garland;
}

// Haldiram's: a timber front with ribbed metal ends, a canopy with marigolds and big windows with the bright shop behind
// them. `place` is the middle of the wall that it stands against.
export function createHaldirams({ x, z, yaw }, leafTexture) {
  const planters = SIDES.map((side) => ({ x: side * 2.95, z: FRONT + 0.4 }));
  const outside = mergeColoured(COLOURS, [
    createBody(),
    createRibs(),
    createGarland(),
    { planter: planters.map((planter) => box(2.1, 0.6, 0.5, planter.x, 0.4, planter.z)) }
  ]);
  const materials = getRoomMaterials();
  const front = mergeLit(
    materials.shell,
    [
      createTimber(),
      createWindows(),
      createEntrance(),
      createNames(),
      ...createFrontLamps(),
      ...createShopShell()
    ],
    HALDIRAMS_LIGHT
  );
  const inside = mergeLit(materials.inside, createShopInside(), HALDIRAMS_LIGHT);
  const plants = createPotPlants(
    planters.map((planter) => ({
      ...planter,
      y: 0.75,
      count: 9,
      width: 1.8,
      depth: 0.25,
      height: 0.3,
      size: 0.5
    })),
    leafTexture,
    SEED
  );
  const building = new THREE.Group();
  building.add(outside, front, createNearbyOnly([inside], LOOK_IN), plants);
  building.position.set(x, 0, z);
  building.rotation.y = yaw;
  return building;
}
