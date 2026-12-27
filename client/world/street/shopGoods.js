import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { pole } from './pole.js';
import { FRONT_DEPTH, PILLAR, STEP_HEIGHT } from './shopfronts.js';
import { wallBox } from './wallBox.js';

// Things that stand and hang at a shop's door, one or two groups for each kind of stock. They are
// only drawn from nearby. The doorway stays free, so they fill the other side of the front.
const DOORWAY = 1.15;
const FRONT_Z = FRONT_DEPTH - 0.04;

export const GOODS_COLOURS = {
  wood: 0x6d5239,
  steel: 0x9a9c9a,
  white: 0xc9c7bd,
  plastic: 0x4d6a80,
  cartonBrown: 0x94775a,
  cartonGrey: 0x8f9490,
  paper: 0xbdb39c,
  spineRed: 0x7c4038,
  spineBlue: 0x45607a,
  spineGreen: 0x54705a,
  leather: 0x4a382c,
  leatherBlack: 0x2c2c2f,
  canvasBlue: 0x3f5068,
  orange: 0xb87430,
  lime: 0x8b9450,
  apple: 0x94473c,
  sweetGold: 0xb98c46,
  sweetPale: 0xb9a887,
  sweetBrown: 0x82502f,
  clay: 0x8f5a40,
  leaf: 0x4c6338,
  medicalGreen: 0x3f7a55,
  willow: 0xb39a70,
  rust: 0x77563f,
  meter: 0x8b8d86
};

const SPINES = ['spineRed', 'spineBlue', 'spineGreen', 'paper'];
const CARTONS = ['cartonBrown', 'cartonGrey', 'paper', 'white'];
const LUGGAGE = ['leather', 'leatherBlack', 'canvasBlue', 'spineRed'];
const FRUIT = ['orange', 'lime', 'apple'];
const SWEETS = ['sweetGold', 'sweetPale', 'sweetBrown', 'lime'];

const pick = (list, random) => list[Math.floor(random() * list.length)];

function addTo(parts, name, ...geometries) {
  (parts[name] ??= []).push(...geometries);
}

// Low-poly fruit, balls and heaps.
function ball(radius, x, y, z) {
  return new THREE.IcosahedronGeometry(radius, 0).translate(x, y, z);
}

function can(radius, height, x, y, z, topRadius = radius) {
  return new THREE.CylinderGeometry(topRadius, radius, height, 7).translate(x, y, z);
}

// Evenly spaced positions in a stretch `width` wide around `middle`.
function spaceOut(count, middle, width) {
  return Array.from(
    { length: count },
    (_, i) => middle + ((i + 0.5) / count - 0.5) * width
  );
}

// Stepped rack with rows of small things, each made by `place(x, y, z)`.
function addRack(parts, { x, width, tiers, count, tierHeight }, place) {
  for (let tier = 0; tier < tiers; tier++) {
    const y = STEP_HEIGHT + (tier + 1) * tierHeight;
    const z = FRONT_Z - 0.12 - tier * 0.12;
    addTo(parts, 'wood', wallBox(width, 0.04, 0.2, x, y - 0.02, z));
    for (const spot of spaceOut(count, x, width - 0.06)) place(spot, y, z);
  }
  const top = STEP_HEIGHT + tiers * tierHeight;
  const back = FRONT_Z - 0.12 * tiers;
  for (const side of [-1, 1]) {
    const edge = x + side * (width / 2 - 0.02);
    addTo(parts, 'wood', pole([edge, STEP_HEIGHT, FRONT_Z], [edge, top, back], 0.02));
  }
}

function addShoes(parts, place, random) {
  addRack(parts, { ...place, tiers: 4, count: 6, tierHeight: 0.26 }, (x, y, z) => {
    const name = pick(LUGGAGE, random);
    addTo(parts, name, wallBox(0.16, 0.07, 0.2, x, y + 0.035, z));
    addTo(parts, name, wallBox(0.16, 0.06, 0.08, x, y + 0.1, z - 0.05));
  });
}

function addBooks(parts, place, random) {
  addRack(parts, { ...place, tiers: 3, count: 8, tierHeight: 0.33 }, (x, y, z) => {
    const tall = 0.2 + random() * 0.07;
    const book = wallBox(0.17, tall, 0.03, 0, tall / 2, 0).rotateX(-0.25);
    addTo(parts, pick(SPINES, random), book.translate(x, y, z));
  });
}

function addSuitcases(parts, { x, width }, random) {
  for (const spot of spaceOut(5, x, width)) {
    const tall = 0.45 + random() * 0.32;
    const name = pick(LUGGAGE, random);
    addTo(
      parts,
      name,
      wallBox(0.34, tall, 0.22, spot, STEP_HEIGHT + tall / 2, FRONT_Z - 0.16)
    );
    const top = STEP_HEIGHT + tall;
    addTo(
      parts,
      'leatherBlack',
      wallBox(0.16, 0.05, 0.04, spot, top + 0.03, FRONT_Z - 0.16)
    );
  }
}

function addHangingBags(parts, { x, width }, random) {
  for (const spot of spaceOut(6, x, width)) {
    const top = 2.2 - random() * 0.25;
    const name = pick(LUGGAGE, random);
    addTo(parts, name, wallBox(0.3, 0.34, 0.13, spot, top - 0.17, 0.34));
    addTo(parts, 'leatherBlack', pole([spot, top, 0.34], [spot, 2.55, 0.34], 0.012));
  }
}

function addFruit(parts, { x, width }, random) {
  for (const spot of spaceOut(3, x, width)) {
    const name = pick(FRUIT, random);
    addTo(
      parts,
      'wood',
      wallBox(0.46, 0.5, 0.36, spot, STEP_HEIGHT + 0.25, FRONT_Z - 0.2)
    );
    for (const [dx, y, dz] of [
      [-0.13, 0.55, 0.08],
      [0, 0.55, 0.1],
      [0.13, 0.55, 0.08],
      [-0.07, 0.55, -0.07],
      [0.08, 0.55, -0.07],
      [0, 0.65, 0.01]
    ]) {
      addTo(parts, name, ball(0.085, spot + dx, STEP_HEIGHT + y, FRONT_Z - 0.2 + dz));
    }
  }
}

// A tea stove with its kettle, glasses in a wire tray and jars of biscuits.
function addTea(parts, { x, width }) {
  const top = STEP_HEIGHT + 0.85;
  const z = FRONT_Z - 0.24;
  addTo(parts, 'steel', wallBox(width, 0.85, 0.44, x, STEP_HEIGHT + 0.425, z));
  addTo(parts, 'steel', can(0.15, 0.2, x - width * 0.32, top + 0.13, z, 0.1));
  addTo(parts, 'leatherBlack', can(0.05, 0.06, x - width * 0.32, top + 0.26, z));
  addTo(
    parts,
    'leatherBlack',
    wallBox(0.44, 0.05, 0.36, x - width * 0.32, top + 0.015, z)
  );
  for (const [i, spot] of spaceOut(5, x + width * 0.18, width * 0.55).entries()) {
    addTo(parts, SWEETS[i % SWEETS.length], can(0.075, 0.22, spot, top + 0.11, z));
    addTo(parts, 'spineRed', can(0.08, 0.04, spot, top + 0.24, z));
  }
}

function addSweets(parts, { x, width }, random) {
  addTo(
    parts,
    'white',
    wallBox(width, 0.62, 0.46, x, STEP_HEIGHT + 0.31, FRONT_Z - 0.25)
  );
  for (const [tier, y] of [0.66, 0.78].entries()) {
    for (const spot of spaceOut(5, x, width - 0.1)) {
      const z = FRONT_Z - 0.14 - tier * 0.2;
      addTo(parts, 'steel', wallBox(0.3, 0.05, 0.18, spot, STEP_HEIGHT + y, z));
      const heap = new THREE.ConeGeometry(0.13, 0.12, 5).scale(1, 1, 0.62);
      addTo(parts, pick(SWEETS, random), heap.translate(spot, STEP_HEIGHT + y + 0.08, z));
    }
  }
}

function addCopier(parts, { x, width }) {
  const z = FRONT_Z - 0.26;
  const left = x - width / 2 + 0.4;
  addTo(parts, 'cartonGrey', wallBox(0.7, 0.78, 0.48, left, STEP_HEIGHT + 0.39, z));
  addTo(parts, 'white', wallBox(0.74, 0.12, 0.5, left, STEP_HEIGHT + 0.84, z));
  addTo(parts, 'paper', wallBox(0.3, 0.05, 0.2, left - 0.1, STEP_HEIGHT + 0.93, z));
  for (const [i, y] of [0.15, 0.4, 0.62].entries()) {
    addTo(
      parts,
      'cartonBrown',
      wallBox(0.5 - i * 0.05, 0.22, 0.34, left + 0.8, STEP_HEIGHT + y, z)
    );
  }
}

function addCartons(parts, { x, width }, random) {
  for (const spot of spaceOut(3, x, width * 0.7)) {
    let y = STEP_HEIGHT;
    for (let i = 0; i < 3; i++) {
      const tall = 0.18 + random() * 0.14;
      addTo(
        parts,
        pick(CARTONS, random),
        wallBox(0.4, tall, 0.3, spot, y + tall / 2, FRONT_Z - 0.2)
      );
      y += tall;
    }
  }
}

// The green cross of a chemist, sticking out so it shows along the footpath.
function addCross(parts, { x }) {
  addTo(parts, 'medicalGreen', wallBox(0.09, 0.42, 0.14, x, 2.42, 0.62));
  addTo(parts, 'medicalGreen', wallBox(0.09, 0.14, 0.42, x, 2.42, 0.62));
}

function addSports(parts, { x, width }, random) {
  for (const spot of spaceOut(5, x - width * 0.15, width * 0.6)) {
    const bat = wallBox(0.11, 0.56, 0.05, 0, 0.28, 0).rotateX(-0.2);
    addTo(parts, 'willow', bat.translate(spot, STEP_HEIGHT, FRONT_Z - 0.06));
    const grip = wallBox(0.035, 0.26, 0.035, 0, 0.69, 0).rotateX(-0.2);
    addTo(parts, 'spineRed', grip.translate(spot, STEP_HEIGHT, FRONT_Z - 0.06));
  }
  for (let i = 0; i < 6; i++) {
    const place = [
      x + width * 0.36 + (i % 2) * 0.17,
      2.3 - Math.floor(i / 2) * 0.2,
      0.36
    ];
    addTo(parts, pick(['orange', 'white', 'spineBlue'], random), ball(0.12, ...place));
  }
}

// A palm in a clay pot at both ends, with stiff leaves that fan out.
function addPlants(parts, { x, width }, random) {
  for (const side of [-1, 1]) {
    const spot = x + side * (width / 2 - 0.18);
    const z = FRONT_Z - 0.24;
    addTo(parts, 'clay', can(0.13, 0.32, spot, STEP_HEIGHT + 0.16, z, 0.18));
    for (let i = 0; i < 9; i++) {
      const length = 0.5 + random() * 0.3;
      const leaf = new THREE.ConeGeometry(0.05, length, 3, 1, true)
        .scale(1, 1, 0.3)
        .translate(0, length / 2, 0)
        .rotateX(0.15 + random() * 0.5)
        .rotateY((i / 9) * Math.PI * 2);
      addTo(parts, 'leaf', leaf.translate(spot, STEP_HEIGHT + 0.28, z));
    }
  }
}

// A folding board with the prices on it.
function addStandee(parts, { x }) {
  const board = wallBox(0.5, 0.85, 0.03, 0, 0.45, 0).rotateX(-0.16);
  addTo(parts, 'wood', board.translate(x, STEP_HEIGHT, FRONT_Z - 0.04));
  const paper = wallBox(0.42, 0.68, 0.02, 0, 0.48, 0.022).rotateX(-0.16);
  addTo(parts, 'paper', paper.translate(x, STEP_HEIGHT, FRONT_Z - 0.04));
}

function addBench(parts, { x, width }) {
  const z = FRONT_Z - 0.2;
  addTo(parts, 'wood', wallBox(width * 0.75, 0.05, 0.3, x, STEP_HEIGHT + 0.42, z));
  for (const spot of spaceOut(2, x, width * 1.1)) {
    addTo(parts, 'steel', wallBox(0.05, 0.4, 0.26, spot, STEP_HEIGHT + 0.2, z));
  }
}

// What each kind of stock puts out, in an open shop and behind a glass front.
const DISPLAYS = {
  clothes: { open: [], glass: [] },
  dresses: { open: [], glass: [addPlants] },
  gadgets: { open: [addStandee], glass: [addStandee] },
  shoes: { open: [addShoes], glass: [addShoes] },
  books: { open: [addBooks], glass: [addBooks] },
  snacks: { open: [addTea], glass: [addTea] },
  copies: { open: [addCopier], glass: [addStandee] },
  medicines: { open: [addCartons, addCross], glass: [addCross] },
  watches: { open: [addStandee], glass: [addPlants] },
  travel: { open: [addStandee], glass: [addPlants] },
  bags: { open: [addSuitcases, addHangingBags], glass: [addSuitcases] },
  sweets: { open: [addSweets], glass: [addSweets] },
  sports: { open: [addSports], glass: [addSports] },
  salon: { open: [addBench], glass: [addBench] },
  dining: { open: [addPlants], glass: [addPlants] }
};
// Shops that sell juice as well as snacks show their fruit instead of a stove.
const FRUIT_SHOP = /Juice/;

function chooseDisplay({ stock, name, front }) {
  if (front === 'closed') return [];
  if (FRUIT_SHOP.test(name)) return [addFruit];
  return DISPLAYS[stock][front];
}

// The electricity meter with its pipe, a door handle, and a lemon with chillies against bad luck.
function addFittings(parts, { width, doorSide, front }) {
  const pillar = -doorSide * (width / 2 - PILLAR.width / 2);
  addTo(parts, 'meter', wallBox(0.2, 0.3, 0.1, pillar, 1.75, PILLAR.depth + 0.05));
  addTo(
    parts,
    'rust',
    pole([pillar, 1.9, PILLAR.depth + 0.03], [pillar, 2.76, PILLAR.depth + 0.03], 0.018)
  );
  if (front === 'closed') return;
  const door = doorSide * (width / 2 - PILLAR.width - 0.5);
  addTo(parts, 'lime', ball(0.04, door, 2.36, 0.36));
  addTo(parts, 'leaf', wallBox(0.03, 0.14, 0.03, door, 2.27, 0.36));
  if (front === 'glass') {
    const handle = doorSide * (width / 2 - PILLAR.width - 0.82);
    addTo(parts, 'steel', wallBox(0.035, 0.45, 0.05, handle, 1.2, 0.17));
  }
}

// Everything at the door of a shop, facing +z around the origin, by colour name.
export function createShopGoods(shop) {
  const { width, doorSide, distance } = shop;
  const random = createRandom(Math.round(distance * 4));
  const parts = {};
  const room = width - PILLAR.width * 2 - DOORWAY - 0.15;
  const place = {
    x: -doorSide * (width / 2 - PILLAR.width - 0.1 - room / 2),
    width: Math.min(room, 3.4)
  };
  for (const add of chooseDisplay(shop)) add(parts, place, random);
  addFittings(parts, shop);
  return parts;
}
