import * as THREE from 'three';
import { box, mergeColoured, sphere } from '../../geometry.js';
import {
  bar,
  createPotPlants,
  createTiledRoof
} from '../../world/street/landmarkParts.js';
import { getRoomMaterials, mergeLit } from '../../world/street/litRooms/litSurface.js';
import {
  createGrid,
  createOpenWall,
  tallBox
} from '../../world/street/litRooms/roomShapes.js';
import { createSignLetters } from '../../world/street/litRooms/signLetters.js';
import { createNearbyOnly } from '../../world/street/nearbyOnly.js';
import { pole } from '../../world/street/pole.js';
import {
  createGlobe,
  createHallInside,
  createHallShell,
  createTerrace,
  EAVE_LAMPS,
  HALL,
  ROOPALI_LIGHT,
  SPOTS,
  TABLE_LAMPS,
  UMBRELLA_Z,
  UMBRELLAS
} from './roopali/room.js';

// Everything here is in metres, seen from the road: x runs to the right along the front, and z
// comes towards the road from the wall of the taller building behind.
const SIDES = [-1, 1];
const SEED = 1954;
const HALF_WIDTH = 4.95;
const FRONT = 3;
const DOOR = { x: -0.7, halfWidth: 0.95 };
const EAVE = { high: 3.6, low: 2.85, front: 4.2 };
const ARCH = { halfWidth: 4.6, bottom: 3.55, rise: 1.4, steps: 16 };
const GABLE = { end: 3.95, top: 5.75 };
const RINGS = { y: 5.95, radii: [0.8, 1.05, 1.3] };
const POT_Z = 6.4;
const PALM_POTS = [-4.5, -3.4, -2.3];
const TREE_POTS = [0.9, 1.8, 2.7, 3.6, 4.5];
const TERRACE_DEPTH = 3.7;
// Metres from which tables and guests can be seen.
const LOOK_IN = 15;
const LETTER_DEPTH = 0.09;
// The names, in our own sign font, by the middle of their baselines.
const NAME = { text: 'Roopali', x: 0, y: 3.9, size: 0.88 };
const MARATHI_NAME = { text: 'रुपाली', x: 0, y: 6.19, size: 0.4 };
const NAME_BOARD = { bottom: 6.08, top: 6.6, halfWidth: 0.74 };

const COLOURS = {
  beige: 0xb3a48c,
  white: 0xe9e8e1,
  steel: 0x8f9596,
  pot: 0xa8472a,
  soil: 0x33261c,
  trunk: 0x6b5844
};
// Points along the arch over the white wall, from left to right.
function getArch() {
  const { halfWidth, bottom, rise, steps } = ARCH;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const share = (i / steps) * 2 - 1;
    return [share * halfWidth, bottom + rise * (1 - share ** 2)];
  });
}

// The walls and the roof round the hall.
function createWalls() {
  return {
    beige: [
      ...SIDES.map((side) => box(0.2, 3.7, FRONT, side * HALF_WIDTH, 1.85, FRONT / 2)),
      box(HALF_WIDTH * 2, 0.45, FRONT, 0, 3.4, FRONT / 2),
      box(HALF_WIDTH * 2, 3.4, 0.2, 0, 1.7, 0.18)
    ]
  };
}

// Stone pillars on both sides of the door, a low wall beside it and the board above.
function createFront() {
  const { x, halfWidth } = DOOR;
  const pillars = [-HALF_WIDTH + 0.2, x - halfWidth - 0.2, x + halfWidth + 0.2, 4.75];
  return {
    stone: [
      ...pillars.map((across) => tallBox(0.4, 3.05, 0.4, across, 1.65, FRONT)),
      box(3.8, 0.85, 0.2, 2.75, 0.55, FRONT)
    ],
    darkGranite: [box(3.8, 0.05, 0.3, 2.75, 1, FRONT)],
    beige: createOpenWall({
      from: -HALF_WIDTH,
      to: HALF_WIDTH,
      bottom: HALL.ceiling,
      top: 3.6,
      z: FRONT + 0.01,
      size: 0.7
    })
  };
}

// The white wall below the arch with the name in raised letters, and the Marathi one on a board inside the rings.
function createNames() {
  const place = (shape, x) => shape.translate(x, 0, FRONT + 0.08);
  const letters = createSignLetters([NAME, MARATHI_NAME], {
    face: 'maroonLetter',
    side: 'maroonLetter',
    depth: LETTER_DEPTH,
    place
  });
  const { halfWidth, bottom, rise } = ARCH;
  const wall = createGrid({ width: 2, height: 1, size: 0.12 }, (across, up) => {
    const share = (across - 1) * 0.995;
    return [share * halfWidth, bottom + up * rise * (1 - share ** 2), FRONT + 0.05];
  });
  const board = NAME_BOARD;
  return {
    ...letters.parts,
    signWhite: [
      wall,
      createGrid(
        { width: board.halfWidth * 2, height: board.top - board.bottom, size: 0.25 },
        (across, up) => [across - board.halfWidth, board.bottom + up, FRONT + 0.06]
      )
    ],
    steel: [
      box(
        board.halfWidth * 2 + 0.06,
        board.top - board.bottom + 0.06,
        0.04,
        0,
        (board.top + board.bottom) / 2,
        FRONT + 0.035
      )
    ]
  };
}

// The lamps in front: globes below the eave, a bulb below each umbrella and spotlights that shine up at the name.
function createFrontLamps() {
  return [
    ...EAVE_LAMPS.map((lamp) => createGlobe(lamp, 0.085)),
    ...TABLE_LAMPS.map((lamp) => createGlobe(lamp, 0.05)),
    {
      metal: SPOTS.flatMap(({ x, y, z }) => [
        new THREE.CylinderGeometry(0.075, 0.05, 0.13, 10)
          .rotateX(-0.6)
          .translate(x, y, z),
        pole([x, y - 0.2, z - 0.15], [x, y - 0.03, z], 0.014)
      ]),
      lamp: SPOTS.map(({ x, y, z }) =>
        new THREE.CircleGeometry(0.066, 10)
          .rotateX(-Math.PI / 2 - 0.6)
          .translate(x, y + 0.058, z - 0.04)
      )
    }
  ];
}

// The pitched beam, the arch below it, the ball in between and the steel rings on top.
function createGable() {
  const arch = getArch();
  const ends = SIDES.map((side) => [side * HALF_WIDTH, GABLE.end]);
  return {
    beige: [
      ...ends.map((end) => bar(end, [0, GABLE.top], 0.36, 0.5, FRONT)),
      ...SIDES.map((side) => box(0.4, 0.7, 0.5, side * (HALF_WIDTH - 0.1), 3.75, FRONT)),
      ...arch.slice(1).map((point, i) => bar(arch[i], point, 0.13, 0.3, FRONT + 0.1))
    ],
    white: [sphere(0.17, 0, 5.18, FRONT + 0.05)],
    steel: RINGS.radii.map((radius) =>
      new THREE.TorusGeometry(radius, 0.025, 4, 14, Math.PI).translate(0, RINGS.y, FRONT)
    )
  };
}

// White board along the eave, cut into small points.
function createFascia() {
  const width = HALF_WIDTH * 2 + 0.3;
  const count = 36;
  const step = width / count;
  const points = Array.from({ length: count }, (_, i) =>
    new THREE.BoxGeometry(step * 0.7, step * 0.7, 0.03)
      .rotateZ(Math.PI / 4)
      .translate(-width / 2 + (i + 0.5) * step, EAVE.low - 0.17, EAVE.front)
  );
  return {
    white: [box(width, 0.2, 0.05, 0, EAVE.low - 0.07, EAVE.front), ...points],
    steel: [-4.7, -1.8, 0.4, 4.7].map((x) => box(0.05, 0.6, 0.05, x, 2.6, FRONT + 0.6))
  };
}

// Sunshade with blue and green panels in turn, which can be seen from below as well.
function createUmbrella(x) {
  const panels = 8;
  const angle = (Math.PI * 2) / panels;
  const sunshade = { blueCloth: [], greenCloth: [] };
  const createPanel = (top, bottom, height, y, i) =>
    new THREE.CylinderGeometry(
      top,
      bottom,
      height,
      1,
      1,
      true,
      i * angle,
      angle
    ).translate(x, y, UMBRELLA_Z);
  for (let i = 0; i < panels; i++) {
    const roof = createPanel(0.03, 1.4, 0.55, 2.55, i);
    const edge = createPanel(1.4, 1.42, 0.16, 2.2, i);
    sunshade[i % 2 === 0 ? 'blueCloth' : 'greenCloth'].push(
      roof,
      edge,
      turnInsideOut(roof),
      turnInsideOut(edge)
    );
  }
  return {
    ...sunshade,
    steel: [pole([x, 0.1, UMBRELLA_Z], [x, 2.8, UMBRELLA_Z], 0.025)],
    white: [new THREE.SphereGeometry(0.05, 8, 6).translate(x, 2.86, UMBRELLA_Z)]
  };
}

// The same cloth seen from its other side.
function turnInsideOut(cloth) {
  const inside = cloth.clone();
  const { array } = inside.index;
  for (let i = 0; i < array.length; i += 3) {
    [array[i], array[i + 1]] = [array[i + 1], array[i]];
  }
  const { normal } = inside.attributes;
  for (let i = 0; i < normal.array.length; i++) normal.array[i] *= -1;
  return inside;
}

// Clay flower pot. Small trees get a trunk.
function createPot(x, hasTrunk) {
  return {
    pot: [
      new THREE.CylinderGeometry(0.33, 0.23, 0.42, 10).translate(x, 0.36, POT_Z),
      new THREE.CylinderGeometry(0.37, 0.37, 0.08, 10).translate(x, 0.56, POT_Z)
    ],
    soil: [new THREE.CylinderGeometry(0.31, 0.31, 0.02, 10).translate(x, 0.6, POT_Z)],
    trunk: hasTrunk ? [pole([x, 0.55, POT_Z], [x + 0.03, 1.4, POT_Z], 0.025)] : []
  };
}

// Bushy palms on the left and thin little trees on the right.
function createPlants(leafTexture) {
  const palm = { count: 9, y: 0.75, height: 0.8, width: 0.7, depth: 0.7, size: 0.95 };
  const tree = { count: 7, y: 0.95, height: 0.8, width: 0.4, depth: 0.4, size: 0.6 };
  const clumps = [
    ...PALM_POTS.map((x) => ({ ...palm, x, z: POT_Z })),
    ...TREE_POTS.map((x) => ({ ...tree, x, z: POT_Z }))
  ];
  return createPotPlants(clumps, leafTexture, SEED);
}

// Hotel Roopali: a wide tiled eave under an arched white gable, a low hall full of tables behind it, and umbrellas and
// potted plants in front. `place` is the middle of the wall that it stands against.
export function createRoopali({ x, z, yaw }, leafTexture) {
  const outside = mergeColoured(COLOURS, [
    createWalls(),
    createGable(),
    ...PALM_POTS.map((pot) => createPot(pot, false)),
    ...TREE_POTS.map((pot) => createPot(pot, true))
  ]);
  const { high, low, front } = EAVE;
  const edge = HALF_WIDTH + 0.15;
  const roof = createTiledRoof([
    [
      [-edge, low, front],
      [edge, low, front],
      [edge, high, FRONT],
      [-edge, high, FRONT]
    ]
  ]);
  const materials = getRoomMaterials();
  const lit = mergeLit(
    materials.shell,
    [
      createFront(),
      createNames(),
      createFascia(),
      createTerrace(HALF_WIDTH, TERRACE_DEPTH),
      ...createFrontLamps(),
      ...UMBRELLAS.map(createUmbrella),
      ...createHallShell()
    ],
    ROOPALI_LIGHT
  );
  const inside = mergeLit(materials.inside, createHallInside(), ROOPALI_LIGHT);
  const building = new THREE.Group();
  building.add(
    outside,
    roof,
    lit,
    createNearbyOnly([inside], LOOK_IN),
    createPlants(leafTexture)
  );
  building.position.set(x, 0, z);
  building.rotation.y = yaw;
  return building;
}
