import * as THREE from 'three';
import { box, mergeColoured, sphere } from '../../geometry.js';
import {
  bar,
  createPotPlants,
  createSignFace,
  createTiledRoof
} from '../../world/street/landmarkParts.js';
import { pole } from '../../world/street/pole.js';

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
const UMBRELLAS = [-3.4, 1.75, 4.1];
const UMBRELLA_Z = 5.3;
const POT_Z = 6.4;
const PALM_POTS = [-4.5, -3.4, -2.3];
const TREE_POTS = [0.9, 1.8, 2.7, 3.6, 4.5];

const COLOURS = {
  beige: 0xb3a48c,
  stone: 0xc2b094,
  white: 0xe9e8e1,
  dark: 0x12100e,
  steel: 0x8f9596,
  blue: 0x1f4fb0,
  green: 0x1f6a3c,
  chairWhite: 0xdfe1e0,
  chairBeige: 0xc9a878,
  table: 0x3b2f28,
  pot: 0xa8472a,
  soil: 0x33261c,
  trunk: 0x6b5844
};
const MAROON = '#4e1522';

// Points along the arch over the white wall, from left to right.
function getArch() {
  const { halfWidth, bottom, rise, steps } = ARCH;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const share = (i / steps) * 2 - 1;
    return [share * halfWidth, bottom + rise * (1 - share ** 2)];
  });
}

// Open dining hall: dark inside, with stone pillars on both sides of the door.
function createHall() {
  const { x, halfWidth } = DOOR;
  const pillars = [-HALF_WIDTH + 0.2, x - halfWidth - 0.2, x + halfWidth + 0.2, 4.75];
  return {
    beige: [
      box(HALF_WIDTH * 2, 0.12, FRONT + 3.7, 0, 0.1, (FRONT + 3.7) / 2),
      ...SIDES.map((side) => box(0.2, 3.7, FRONT, side * HALF_WIDTH, 1.85, FRONT / 2)),
      box(HALF_WIDTH * 2, 0.15, FRONT, 0, 3.6, FRONT / 2)
    ],
    dark: [box(HALF_WIDTH * 2, 3.4, 0.05, 0, 1.8, FRONT - 0.4)],
    stone: [
      ...pillars.map((across) => box(0.4, 3.2, 0.4, across, 1.7, FRONT)),
      box(3.8, 0.85, 0.2, 2.75, 0.55, FRONT)
    ]
  };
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

// Sunshade with blue and green panels in turn.
function createUmbrella(x) {
  const panels = 8;
  const angle = (Math.PI * 2) / panels;
  const sunshade = { blue: [], green: [], steel: [], white: [] };
  for (let i = 0; i < panels; i++) {
    const part = [1, 1, i * angle, angle];
    sunshade[i % 2 === 0 ? 'blue' : 'green'].push(
      new THREE.CylinderGeometry(
        0.03,
        1.4,
        0.55,
        part[0],
        part[1],
        true,
        part[2],
        part[3]
      ).translate(x, 2.55, UMBRELLA_Z),
      new THREE.CylinderGeometry(
        1.4,
        1.42,
        0.16,
        part[0],
        part[1],
        true,
        part[2],
        part[3]
      ).translate(x, 2.2, UMBRELLA_Z)
    );
  }
  sunshade.steel.push(pole([x, 0.1, UMBRELLA_Z], [x, 2.8, UMBRELLA_Z], 0.025));
  sunshade.white.push(sphere(0.05, x, 2.86, UMBRELLA_Z));
  return sunshade;
}

// Plastic chair turned by `yaw`, facing +z when it is 0.
function createChair(x, z, yaw, colour) {
  const parts = [
    box(0.44, 0.04, 0.44, 0, 0.45, 0),
    box(0.42, 0.42, 0.04, 0, 0.7, -0.22),
    ...SIDES.flatMap((side) =>
      SIDES.map((end) => box(0.04, 0.45, 0.04, side * 0.19, 0.22, end * 0.19))
    )
  ];
  return { [colour]: parts.map((part) => part.rotateY(yaw).translate(x, 0.15, z)) };
}

// Table under an umbrella with a chair on each side.
function createTable(x, i) {
  const colour = i % 2 === 0 ? 'chairWhite' : 'chairBeige';
  return [
    {
      table: [box(0.9, 0.04, 0.8, x, 0.88, UMBRELLA_Z)],
      steel: [box(0.06, 0.75, 0.06, x + 0.2, 0.5, UMBRELLA_Z)]
    },
    createChair(x - 0.7, UMBRELLA_Z, Math.PI / 2 + 0.2, colour),
    createChair(x + 0.7, UMBRELLA_Z, -Math.PI / 2 - 0.15, colour)
  ];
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

// Hotel Roopali: a wide tiled eave under an arched white gable, with umbrellas, plastic chairs
// and potted plants in front. `place` is the middle of the wall that it stands against.
export function createRoopali({ x, z, yaw }, leafTexture) {
  const building = mergeColoured(COLOURS, [
    createHall(),
    createGable(),
    createFascia(),
    ...UMBRELLAS.map(createUmbrella),
    ...UMBRELLAS.flatMap(createTable),
    ...PALM_POTS.map((pot) => createPot(pot, false)),
    ...TREE_POTS.map((pot) => createPot(pot, true))
  ]);
  const { high, low, front } = EAVE;
  const edge = HALF_WIDTH + 0.15;
  building.add(
    createTiledRoof([
      [
        [-edge, low, front],
        [edge, low, front],
        [edge, high, FRONT],
        [-edge, high, FRONT]
      ]
    ]),
    createSignFace({
      outline: getArch(),
      z: FRONT + 0.05,
      background: '#e9e8e1',
      words: [{ text: 'Roopali', x: 0, y: 4.2, size: 0.85, colour: MAROON }]
    }),
    // The Marathi name stands inside the rings on top.
    createSignFace({
      outline: [
        [-0.72, 6.08],
        [0.72, 6.08],
        [0.72, 6.56],
        [-0.72, 6.56]
      ],
      z: FRONT + 0.06,
      background: '#e9e8e1',
      words: [{ text: 'रुपाली', x: 0, y: 6.32, size: 0.38, colour: MAROON }]
    }),
    createPlants(leafTexture)
  );
  building.position.set(x, 0, z);
  building.rotation.y = yaw;
  return building;
}
