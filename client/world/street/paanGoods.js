import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { JAR_NAMES, SACHET_NAMES } from './paanPictures.js';
import { createCrate, createRod, createSheet, paint } from './stallParts.js';

const BRASS = 0xd9a23c;
const STEEL = 0xc9cdd0;
const LID = 0xb3261f;
const PASTES = [0x7a2c16, 0xf2eee2];
const WHITE = 0xffffff;
const LEAF_TINTS = [0xffffff, 0xd8ecc0, 0xb4d49a];
// Outlines of round things from the foot to the top, as [radius, height] in metres.
const POT = [
  [0.035, 0],
  [0.062, 0.025],
  [0.07, 0.06],
  [0.05, 0.095],
  [0.036, 0.108],
  [0.052, 0.125]
];
const TIN = [
  [0.048, 0],
  [0.048, 0.085],
  [0.052, 0.087],
  [0.05, 0.1],
  [0.01, 0.112],
  [0.008, 0.125]
];
const TRAY = [
  [0.001, 0.004],
  [0.135, 0.004],
  [0.155, 0.022]
];
const JAR = { radius: 0.066, height: 0.17 };
// The strings of sachets: how many, how far down the long ones at the sides and the short ones above the
// seller hang, and half the width that stays open for him.
const STRINGS = { count: 15, long: 0.66, short: 0.24, gap: 0.36, width: 0.082 };

// Something round and plain, turned from an outline.
function createTurned(outline, sides, [x, y, z], tint) {
  const points = outline.map(([radius, height]) => new THREE.Vector2(radius, height));
  const turned = new THREE.LatheGeometry(points, sides);
  return paint(turned.translate(x, y, z), 'white', tint);
}

// A glass jar with its lid.
function createJar(name, [x, y, z], size = 1, lid = LID) {
  const radius = JAR.radius * size;
  const height = JAR.height * size;
  const glass = new THREE.CylinderGeometry(radius, radius, height, 9, 1, true);
  const top = new THREE.CylinderGeometry(radius * 0.86, radius * 0.9, 0.035, 9);
  return [
    paint(glass.translate(x, y + height / 2, z), name),
    paint(top.translate(x, y + height + 0.017, z), 'white', lid)
  ];
}

// A mound of betel leaves in rings that overlap, each leaf with its tip outwards.
function createLeafMound([x, y, z], random) {
  const rings = [
    { count: 11, radius: 0.13, height: 0.012, tilt: 0.12 },
    { count: 9, radius: 0.095, height: 0.034, tilt: 0.3 },
    { count: 6, radius: 0.05, height: 0.058, tilt: 0.42 }
  ];
  return rings.flatMap(({ count, radius, height, tilt }) =>
    Array.from({ length: count }, (_, i) => {
      const angle = ((i + random() * 0.4) / count) * Math.PI * 2;
      const [size, slope] = [0.15 + random() * 0.03, tilt + random() * 0.12];
      const tint = LEAF_TINTS[Math.floor(random() * LEAF_TINTS.length)];
      // It curls up along its middle.
      return createSheet(
        (across, up) => {
          const side = (across - 0.5) * size;
          const out = (0.5 - up) * size;
          const curl = Math.abs(across - 0.5) * 0.03;
          return [
            radius + out * Math.cos(slope),
            height + curl - out * Math.sin(slope) + i * 0.0012,
            side
          ];
        },
        2,
        2,
        'betelLeaf',
        tint
      )
        .rotateY(angle)
        .translate(x, y, z);
    })
  );
}

// Folded paans on a steel tray.
function createTray([x, y, z]) {
  const paans = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    const away = i === 8 ? 0 : 0.09;
    const cone = new THREE.ConeGeometry(0.03, 0.055, 4, 1, true);
    return paint(
      cone
        .rotateY(angle)
        .translate(x + Math.cos(angle) * away, y + 0.034, z + Math.sin(angle) * away),
      'white',
      i % 2 ? 0x2c6a28 : 0x3f8434
    );
  });
  return [createTurned(TRAY, 14, [x, y, z], STEEL), ...paans];
}

// Everything on the counter, whose top is `y` high. It shines, because it is wet, or of metal or glass.
export function createCounterGoods(y, random) {
  const pots = [
    [0.2, y, -0.36],
    [0.14, y, 0.42]
  ].map((place) => createTurned(POT, 10, place, BRASS));
  const tins = [0.5, 0.62].flatMap((z) =>
    [0.22, 0.36].map((x) => createTurned(TIN, 9, [x, y, z], STEEL))
  );
  // Kattha and chuna, open.
  const pastes = PASTES.flatMap((tint, i) => {
    const place = [0.52, y, 0.5 + i * 0.13];
    const paste = new THREE.CircleGeometry(0.05, 9).rotateX(-Math.PI / 2);
    return [
      createTurned(POT.slice(0, 4), 9, place, BRASS),
      paint(paste.translate(place[0], y + 0.09, place[2]), 'white', tint)
    ];
  });
  const jars = JAR_NAMES.flatMap((name, i) =>
    createJar(name, [i % 2 ? 0.5 : 0.3, y, i < 2 ? -0.64 : -0.49], 1.05)
  );
  return [
    ...createLeafMound([0.43, y + 0.012, -0.15], random),
    ...createLeafMound([0.3, y + 0.012, 0.14], random),
    ...createTray([0.5, y + 0.012, 0.27]),
    ...pots,
    ...tins,
    ...pastes,
    ...jars
  ];
}

// The red cloth over the middle of the counter, from its back to `front` and down over the edge.
export function createWetCloth(y, front) {
  const outline = [
    [0.08, y + 0.006],
    [front + 0.012, y + 0.006],
    [front + 0.03, y - 0.19]
  ];
  return createSheet(
    (across, up) => {
      const row = Math.round((1 - up) * 2);
      const [x, height] = outline[row];
      const z = lerp(0.42, -0.42, across);
      const wave = row === 2 ? Math.sin(z * 34) * 0.014 : 0;
      return [x + wave, height + (row === 2 ? Math.sin(z * 9) * 0.018 : 0), z];
    },
    16,
    2,
    'wetCloth'
  );
}

// Jars and tins on one shelf behind the seller.
export function createShelfGoods(x, y, from, random) {
  return Array.from({ length: 8 }, (_, i) => {
    const place = [x + (random() - 0.5) * 0.03, y, -0.61 + i * 0.174];
    if ((i + from) % 4 === 3)
      return [
        createTurned(
          TIN.map(([radius, height]) => [radius * 1.3, height * 1.5]),
          9,
          place,
          i % 3 ? BRASS : STEEL
        )
      ];
    const lid = i % 2 ? LID : 0xd8a83a;
    return createJar(JAR_NAMES[(i + from) % JAR_NAMES.length], place, 1, lid);
  }).flat();
}

// Strings of sachets that hang from a rail at x and y, long at the sides and short above the seller.
export function createSachetStrings({ x, y, halfLength }, { isNear }, random) {
  const { count, long, short, gap, width } = STRINGS;
  return Array.from({ length: count }, (_, i) => {
    const z = lerp(-halfLength, halfLength, (i + 0.5) / count);
    const isAtSide = Math.abs(z) > gap;
    const length = (isAtSide ? long : short) * (0.86 + random() * 0.22);
    const pieces = isNear ? (isAtSide ? 8 : 3) : 1;
    const phase = random() * 6;
    const yaw = (random() - 0.5) * 0.5;
    return createSheet(
      (across, up) => {
        const down = (1 - up) * length;
        const side = (across - 0.5) * width;
        // Every sachet hangs a little differently, so that they do not all shine at once.
        const bend = isNear ? Math.sin(up * pieces * 2.4 + phase) * 0.007 : 0;
        const belly = isNear && across === 0.5 ? 0.012 : 0;
        return [
          x + bend + belly + side * Math.sin(yaw),
          y - down,
          z - side * Math.cos(yaw)
        ];
      },
      isNear ? 2 : 1,
      pieces,
      SACHET_NAMES[(i + 2 * Math.floor(i / 3)) % SACHET_NAMES.length],
      WHITE,
      isAtSide ? 1 : 3 / 8
    );
  });
}

// A lemon and green chillies on a thread, against the evil eye.
export function createLemonCharm([x, y, z]) {
  const lemon = new THREE.SphereGeometry(0.026, 7, 5).scale(1, 1.25, 1);
  const chillies = [0, 1, 2, 3, 4].map((i) => {
    const lean = (i - 2) * 0.02;
    const top = y - 0.21 - (i % 2) * 0.012;
    return createRod(
      [x, top, z],
      [x + lean * 0.4, top - 0.085, z + lean],
      0.008,
      0x2f7a24
    );
  });
  return [
    createRod([x, y, z], [x, y - 0.27, z], 0.003, 0x1c1c1c),
    paint(lemon.translate(x, y - 0.165, z), 'white', 0xe8cf2c),
    ...chillies
  ];
}

// An old drum for whoever is polite enough to use it, brown from years of gutka.
export function createSpitDrum([x, y, z]) {
  const drum = new THREE.CylinderGeometry(0.15, 0.14, 0.34, 11, 1, true);
  const inside = new THREE.CircleGeometry(0.145, 11).rotateX(-Math.PI / 2);
  return [
    paint(drum.translate(x, y + 0.17, z), 'rustyTin', 0xb98a62),
    paint(inside.translate(x, y + 0.28, z), 'white', 0x3a1f12)
  ];
}

// The boards that the shelves are made of.
export function createShelf(x, y) {
  return createCrate([0.2, 0.025, 1.42], { x, y, z: 0 }, { side: 'wood' });
}
