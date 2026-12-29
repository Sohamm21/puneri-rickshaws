import * as THREE from 'three';
import { box } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { createLivedInDetails } from './livedInDetails.js';
import { wearWalls } from './wallWear.js';
import { wallBox } from './wallBox.js';

// How the balconies of a building are arranged: none, here and there, one above the other, or one
// long gallery on every floor.
export const BALCONIES = ['none', 'scattered', 'stacked', 'gallery'];
const BALCONY_CHANCE = 0.2;
const STACK_CHANCE = 0.4;
const BALCONY_WIDTH = 2.5;
const MIN_BALCONY_BAY = 2.8;
const MIN_GALLERY_LENGTH = 6;
const EDGE_TANK_CHANCE = 0.55;
const AIR_CONDITIONER_CHANCE = 0.18;
const PARAPET_HEIGHT = 0.9;
const MIN_ROOF_AREA = 80;
const PILASTER = { width: 0.36, depth: 0.13, baysApart: 2 };
const SLAB = { height: 0.26, depth: 0.2 };

export function createDetailMaterials() {
  const surface = (color, roughness = 0.9) =>
    new THREE.MeshStandardMaterial({ color, roughness });
  return {
    // Painted with its building, in buildings.js.
    concrete: wearWalls(
      chooseScan(
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
        'plaster'
      )
    ),
    metal: surface(0x4a4f52, 0.6),
    appliance: surface(0xdedfdc, 0.6),
    tank: surface(0x1f2123, 0.5)
  };
}

// Returns functions that `put` a shape or `place` a box on a wall, `along` it from its start and
// `out` from it.
function createWallPlacer([ax, az], [bx, bz]) {
  const length = Math.hypot(bx - ax, bz - az);
  const directionX = (bx - ax) / length;
  const directionZ = (bz - az) / length;
  const outwardX = -directionZ;
  const outwardZ = directionX;
  const yaw = Math.atan2(outwardX, outwardZ);

  function put(geometry, along, y, out) {
    return geometry
      .rotateY(yaw)
      .translate(
        ax + directionX * along + outwardX * out,
        y,
        az + directionZ * along + outwardZ * out
      );
  }
  const place = (width, height, depth, along, y, out) =>
    put(wallBox(width, height, depth, 0, 0, 0), along, y, out);
  return { length, put, place };
}

function createBalcony(place, along, floorY, width) {
  const side = width / 2 - 0.04;
  return [
    place(width, 0.12, 1, along, floorY + 0.06, 0.5),
    place(width, 0.75, 0.08, along, floorY + 0.5, 0.96),
    place(0.08, 0.75, 1, along - side, floorY + 0.5, 0.5),
    place(0.08, 0.75, 1, along + side, floorY + 0.5, 0.5)
  ];
}

// An air conditioner under a window. Its grille is only a picture's worth of depth.
function addAirConditioner(details, { put, place }, along, floorY) {
  details.appliance.push(place(0.85, 0.55, 0.32, along, floorY + 0.35, 0.18));
  const grille = new THREE.PlaneGeometry(0.5, 0.4);
  details.metal.push(put(grille, along - 0.1, floorY + 0.35, 0.35));
}

// A black water tank on a stand at the edge of the roof, where it can be seen from the street.
function createEdgeTank({ length, put }, top, random) {
  const along = length * (0.2 + random() * 0.6);
  const tank = new THREE.CylinderGeometry(0.62, 0.62, 1.25, 9, 1, true);
  const lid = new THREE.ConeGeometry(0.62, 0.28, 9, 1, true);
  return [put(tank, along, top + 1.45, -1.1), put(lid, along, top + 2.2, -1.1)];
}

// The edge of the slab over the shops, and flat pillars up the wall between some of the windows.
function createRelief(place, length, bays, floors, hasPillars) {
  const bottom = floors[0].floorY;
  const height = floors.at(-1).ceilingY - bottom;
  const { width, depth, baysApart } = PILASTER;
  const relief = [
    place(length, SLAB.height, SLAB.depth, length / 2, bottom, SLAB.depth / 2)
  ];
  if (!hasPillars) return relief;
  for (let bay = baysApart; bay < bays; bay += baysApart) {
    const along = (bay * length) / bays;
    relief.push(place(width, height, depth, along, bottom + height / 2, depth / 2));
  }
  return relief;
}

// Which bays of a wall have a balcony on one floor. `stacks` says it for the whole wall.
function hasBalcony(balconies, stacks, bay, roll) {
  if (balconies === 'stacked') return stacks[bay];
  return balconies === 'scattered' && roll < BALCONY_CHANCE;
}

// Ledges, balconies and air conditioners give walls real depth that catches the sun. `look` is that
// of the building: its `bayWidth`, how its `balconies` are arranged and whether it `hasPillars`.
// `livedIn` in the result is for createLivedInView.
export function createWallDetails(start, end, { floors, top, look, random }) {
  const placer = createWallPlacer(start, end);
  const { length, place } = placer;
  const bays = Math.max(1, Math.round(length / look.bayWidth));
  const details = { concrete: [], metal: [], appliance: [], tank: [] };
  if (floors.length > 0) {
    details.concrete.push(...createRelief(place, length, bays, floors, look.hasPillars));
  }
  const canHoldBalcony = length / bays > MIN_BALCONY_BAY;
  const hasGallery = look.balconies === 'gallery' && length > MIN_GALLERY_LENGTH;
  const stacks = Array.from({ length: bays }, () => random() < STACK_CHANCE);
  const balconies = [];

  floors.forEach(({ floorY, ceilingY }, floor) => {
    details.concrete.push(place(length, 0.1, 0.5, length / 2, ceilingY - 0.52, 0.25));
    // Shop signs cover the first floor, so nothing sticks out there.
    if (floor === 0) return;
    if (hasGallery) {
      details.concrete.push(...createBalcony(place, length / 2, floorY, length));
    }
    for (let bay = 0; bay < bays; bay++) {
      const along = ((bay + 0.5) * length) / bays;
      const roll = random();
      if (hasGallery) {
        balconies.push({ along, floorY, width: BALCONY_WIDTH });
      } else if (canHoldBalcony && hasBalcony(look.balconies, stacks, bay, roll)) {
        details.concrete.push(...createBalcony(place, along, floorY, BALCONY_WIDTH));
        balconies.push({ along, floorY, width: BALCONY_WIDTH });
      } else if (roll > 1 - AIR_CONDITIONER_CHANCE) {
        addAirConditioner(details, placer, along, floorY);
      }
    }
  });
  if (length > MIN_GALLERY_LENGTH && random() < EDGE_TANK_CHANCE) {
    details.tank.push(...createEdgeTank(placer, top, random));
  }
  const bottom = floors[0]?.floorY ?? top;
  return {
    ...details,
    livedIn: createLivedInDetails(placer, { balconies, bottom, top, random })
  };
}

export function createParapet(start, end, top) {
  const { length, place } = createWallPlacer(start, end);
  return {
    concrete: [
      place(length, PARAPET_HEIGHT, 0.18, length / 2, top + PARAPET_HEIGHT / 2, -0.09)
    ]
  };
}

export function createRoofDetails(corners, area, top, random) {
  if (area < MIN_ROOF_AREA) return {};
  const x = corners.reduce((sum, corner) => sum + corner[0], 0) / corners.length;
  const z = corners.reduce((sum, corner) => sum + corner[1], 0) / corners.length;
  const tankX = x + 2.4 + random();
  return {
    concrete: [box(3, 2.4, 3, x, top + 1.2, z)],
    tank: [
      new THREE.CylinderGeometry(0.65, 0.65, 1.3, 10, 1, true).translate(
        tankX,
        top + 1.2,
        z
      ),
      new THREE.ConeGeometry(0.6, 0.25, 10, 1, true).translate(tankX, top + 1.95, z)
    ],
    metal: [box(1.4, 0.5, 1.4, tankX, top + 0.25, z)]
  };
}
