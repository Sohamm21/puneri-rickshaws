import * as THREE from 'three';
import { box } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { wearWalls } from './wallWear.js';
import { wallBox } from './wallBox.js';

const BALCONY_CHANCE = 0.2;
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

// Returns a function that places boxes on a wall, `along` it from its start and `out` from it.
function createWallPlacer([ax, az], [bx, bz]) {
  const length = Math.hypot(bx - ax, bz - az);
  const directionX = (bx - ax) / length;
  const directionZ = (bz - az) / length;
  const outwardX = -directionZ;
  const outwardZ = directionX;
  const yaw = Math.atan2(outwardX, outwardZ);

  function place(width, height, depth, along, y, out) {
    return wallBox(width, height, depth, 0, 0, 0)
      .rotateY(yaw)
      .translate(
        ax + directionX * along + outwardX * out,
        y,
        az + directionZ * along + outwardZ * out
      );
  }
  return { length, place };
}

function createBalcony(place, along, floorY) {
  return [
    place(2.5, 0.12, 1, along, floorY + 0.06, 0.5),
    place(2.5, 0.75, 0.08, along, floorY + 0.5, 0.96),
    place(0.08, 0.75, 1, along - 1.21, floorY + 0.5, 0.5),
    place(0.08, 0.75, 1, along + 1.21, floorY + 0.5, 0.5)
  ];
}

// The edge of the slab over the shops, and flat pillars up the wall between some of the windows.
function createRelief(place, length, bays, floors) {
  const bottom = floors[0].floorY;
  const height = floors.at(-1).ceilingY - bottom;
  const { width, depth, baysApart } = PILASTER;
  const relief = [
    place(length, SLAB.height, SLAB.depth, length / 2, bottom, SLAB.depth / 2)
  ];
  for (let bay = baysApart; bay < bays; bay += baysApart) {
    const along = (bay * length) / bays;
    relief.push(place(width, height, depth, along, bottom + height / 2, depth / 2));
  }
  return relief;
}

// Ledges, balconies and air conditioners give walls real depth that catches the sun.
export function createWallDetails(start, end, { floors, bayWidth, random }) {
  const { length, place } = createWallPlacer(start, end);
  const bays = Math.max(1, Math.round(length / bayWidth));
  const details = { concrete: [], metal: [], appliance: [] };
  if (floors.length > 0) {
    details.concrete.push(...createRelief(place, length, bays, floors));
  }

  floors.forEach(({ floorY, ceilingY }, floor) => {
    details.concrete.push(place(length, 0.1, 0.5, length / 2, ceilingY - 0.52, 0.25));
    // Shop signs cover the first floor, so nothing sticks out there.
    if (floor === 0) return;
    for (let bay = 0; bay < bays; bay++) {
      const along = ((bay + 0.5) * length) / bays;
      const roll = random();
      if (roll < BALCONY_CHANCE && length / bays > 2.8) {
        details.concrete.push(...createBalcony(place, along, floorY));
      } else if (roll > 1 - AIR_CONDITIONER_CHANCE) {
        details.appliance.push(place(0.85, 0.55, 0.32, along, floorY + 0.35, 0.18));
        details.metal.push(place(0.5, 0.4, 0.02, along - 0.1, floorY + 0.35, 0.35));
      }
    }
  });
  return details;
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
      new THREE.CylinderGeometry(0.65, 0.65, 1.3, 12).translate(tankX, top + 1.2, z),
      new THREE.CylinderGeometry(0.25, 0.6, 0.2, 12).translate(tankX, top + 1.95, z)
    ],
    metal: [box(1.4, 0.5, 1.4, tankX, top + 0.25, z)]
  };
}
