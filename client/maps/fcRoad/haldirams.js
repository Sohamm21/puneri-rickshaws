import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { createPotPlants, createSignFace } from '../../world/street/landmarkParts.js';
import { pole } from '../../world/street/pole.js';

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
const RED = '#b3132b';
const TIMBER = '#c99b6b';

const COLOURS = {
  timber: 0xc99b6b,
  groove: 0x8f6a45,
  metal: 0x3a4348,
  metalDark: 0x2a3135,
  glass: 0x26302f,
  inside: 0x35271c,
  red: 0xa0142a,
  carpet: 0xa81526,
  planter: 0x55585a,
  counter: 0xdcd9d2,
  lamp: 0xffe3a0,
  orange: 0xe07a12,
  yellow: 0xe9b41c,
  roof: 0x6f6c66
};

// The block itself, with timber boards on the front that have dark grooves between them.
function createBody() {
  const grooves = Array.from({ length: 9 }, (_, i) => 0.5 + i * 0.4);
  const fasciaMiddle = (FASCIA.bottom + FASCIA.top) / 2;
  return {
    metalDark: [
      ...SIDES.map((side) =>
        box(0.1, FASCIA.top, FRONT, side * (HALF_WIDTH - 0.05), FASCIA.top / 2, FRONT / 2)
      ),
      box(HALF_WIDTH * 2 + 0.2, 0.1, 0.5, 0, FASCIA.top, FRONT),
      box(HALF_WIDTH * 2 + 0.1, 0.07, 0.3, 0, FASCIA.bottom, FRONT)
    ],
    roof: [box(HALF_WIDTH * 2, 0.1, FRONT, 0, FASCIA.top - 0.06, FRONT / 2)],
    timber: [
      box(HALF_WIDTH * 2, FASCIA.top - FASCIA.bottom, 0.2, 0, fasciaMiddle, FRONT),
      ...SIDES.map((side) =>
        box(
          CENTRE_HALF_WIDTH - DOOR.halfWidth,
          FASCIA.bottom,
          0.3,
          (side * (CENTRE_HALF_WIDTH + DOOR.halfWidth)) / 2,
          FASCIA.bottom / 2,
          FRONT - 0.1
        )
      ),
      box(
        DOOR.halfWidth * 2,
        FASCIA.bottom - DOOR.top,
        0.3,
        0,
        (FASCIA.bottom + DOOR.top) / 2,
        FRONT - 0.1
      )
    ],
    groove: grooves
      .filter((y) => y > DOOR.top)
      .map((y) => box(CENTRE_HALF_WIDTH * 2, 0.015, 0.01, 0, y, FRONT + 0.055))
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

// Shop windows on both sides, with a red band across, round lamps inside and a counter.
function createWindows() {
  const width = RIB_FROM - CENTRE_HALF_WIDTH;
  const middle = (RIB_FROM + CENTRE_HALF_WIDTH) / 2;
  const back = FRONT - 0.45;
  const ribs = Array.from({ length: 12 }, (_, i) => (i + 0.5) / 12 - 0.5);
  return {
    glass: SIDES.map((side) => box(width, 1.75, 0.04, side * middle, 3.27, back)),
    inside: SIDES.map((side) => box(width, 2.1, 0.04, side * middle, 1.1, back - 0.02)),
    red: SIDES.flatMap((side) => [
      box(width, 0.5, 0.05, side * middle, 2.4, back + 0.1),
      ...ribs.map((share) =>
        box(0.04, 0.5, 0.05, side * middle + share * width, 2.4, back + 0.13)
      )
    ]),
    metalDark: SIDES.flatMap((side) => [
      box(width, 0.06, 0.5, side * middle, 2.12, FRONT - 0.25),
      box(0.05, FASCIA.bottom, 0.06, side * middle, FASCIA.bottom / 2, back + 0.04)
    ]),
    counter: [box(width, 0.85, 0.2, -middle, 0.45, back + 0.1)],
    lamp: SIDES.flatMap((side) =>
      [-0.7, 0, 0.7].map((x) =>
        new THREE.IcosahedronGeometry(0.11, 1).translate(
          side * middle + x,
          1.75,
          back + 0.06
        )
      )
    )
  };
}

// Glass doors, the flat canopy hanging over them and a red carpet.
function createEntrance() {
  const { halfWidth, top } = DOOR;
  const { y, reach } = CANOPY;
  return {
    inside: [box(halfWidth * 2, top, 0.05, 0, top / 2, FRONT - 0.2)],
    metalDark: [
      ...[-1, 0, 1].map((side) =>
        box(0.06, top, 0.08, side * (halfWidth - 0.03), top / 2, FRONT - 0.14)
      ),
      box(halfWidth * 2, 0.08, 0.08, 0, top - 0.04, FRONT - 0.14),
      box(CANOPY.halfWidth * 2, 0.12, reach, 0, y, FRONT + reach / 2),
      ...SIDES.map((side) =>
        pole([side * 1.8, 3.9, FRONT + 0.1], [side * 1.8, y, FRONT + reach - 0.1], 0.015)
      )
    ],
    carpet: [box(HALF_WIDTH * 2, 0.02, 2, 0, 0.12, FRONT + 1)]
  };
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

// Haldiram's: a timber front with ribbed metal ends, big windows and a canopy with marigolds.
// `place` is the middle of the wall that it stands against.
export function createHaldirams({ x, z, yaw }, leafTexture) {
  const planters = SIDES.map((side) => ({ x: side * 2.95, z: FRONT + 0.4 }));
  const building = mergeColoured(COLOURS, [
    createBody(),
    createRibs(),
    createWindows(),
    createEntrance(),
    createGarland(),
    { planter: planters.map((planter) => box(2.1, 0.6, 0.5, planter.x, 0.4, planter.z)) }
  ]);
  const edge = HALF_WIDTH - 0.02;
  building.add(
    createSignFace({
      outline: [
        [-edge, FASCIA.bottom + 0.04],
        [edge, FASCIA.bottom + 0.04],
        [edge, FASCIA.top - 0.06],
        [-edge, FASCIA.top - 0.06]
      ],
      z: FRONT + 0.11,
      background: TIMBER,
      words: [
        { text: "Haldiram's", x: 0, y: 4.72, size: 0.95, colour: RED },
        { text: 'हल्दीराम', x: -3.9, y: 4.35, size: 0.3, colour: RED }
      ]
    }),
    createPotPlants(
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
    )
  );
  building.position.set(x, 0, z);
  building.rotation.y = yaw;
  return building;
}
