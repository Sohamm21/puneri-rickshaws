import * as THREE from 'three';
import { isNearLane } from '../../../shared/street/lanes.js';
import { createRandom } from '../../../shared/random.js';
import { groupByArea, mergeParts } from '../../geometry.js';
import {
  createDetailMaterials,
  createParapet,
  createRoofDetails,
  createWallDetails
} from './facadeDetails.js';
import {
  createFacadeMaterials,
  GROUND_BAYS,
  UPPER_BAYS,
  UPPER_FLOORS
} from './facadeTextures.js';

const SEED = 1885;
const DETAIL_SEED = 1886;
const GROUND_FLOOR_HEIGHT = 3.9;
const FLOOR_HEIGHT = 3.1;
const BAY_WIDTH = 3.6;
const SMALL_BUILDING_AREA = 90;
const DETAILED_WALL_OFFSET = 26;
const DETAILED_LANE_GAP = 7;
const WALL_COLOURS = [
  0xcbc4b4, 0xb9ae9c, 0xb4b5ae, 0xcabb98, 0xa9afb1, 0xb8a090, 0xdcd9d0, 0xa79c8e, 0xc6bfb1
];
const HOME_COLOURS = [
  0xd9c7a0, 0xc9a28c, 0xb9c4c0, 0xd8d2c0, 0xc7b27f, 0xa9b6bd, 0xcdb9a6, 0xb98f78
];
const ROOF_COLOUR = new THREE.Color(0x8c8479);

function signedArea(outline) {
  return (
    outline.reduce((sum, [x, z], i) => {
      const [nextX, nextZ] = outline[(i + 1) % outline.length];
      return sum + nextX * z - x * nextZ;
    }, 0) / 2
  );
}

function getWalls(corners) {
  return corners.map((corner, i) => [corner, corners[(i + 1) % corners.length]]);
}

// Most buildings have no height in the map data, so those get a plausible one.
function chooseLevels(levels, area, random) {
  if (levels) return levels;
  if (area < SMALL_BUILDING_AREA) return 1 + Math.floor(random() * 2);
  return 2 + Math.floor(random() * 4);
}

function planBuilding({ outline, levels, isResidential = false }, random) {
  const area = signedArea(outline);
  const upperLevels = chooseLevels(levels, Math.abs(area), random) - 1;
  // Homes have windows on the ground floor instead of tall shopfronts.
  const groundHeight = isResidential ? FLOOR_HEIGHT : GROUND_FLOOR_HEIGHT;
  const colours = isResidential ? HOME_COLOURS : WALL_COLOURS;
  return {
    outline,
    // Walls face outwards only when the corners run anticlockwise.
    corners: area > 0 ? outline : [...outline].reverse(),
    area: Math.abs(area),
    upperLevels,
    isResidential,
    groundHeight,
    top: groundHeight + upperLevels * FLOOR_HEIGHT,
    colour: new THREE.Color(colours[Math.floor(random() * colours.length)]),
    x: outline[0][0],
    z: outline[0][1]
  };
}

export function planBuildings(buildings) {
  const random = createRandom(SEED);
  return buildings.map((building) => planBuilding(building, random));
}

// The bays that addWalls and drawGroundFloor show as an open shop, as { x, z, width } of their
// middle. Homes have none.
export function findOpenFronts(plans) {
  return plans
    .filter(({ isResidential }) => !isResidential)
    .flatMap(({ corners }) =>
      getWalls(corners).flatMap(([[ax, az], [bx, bz]], wall) => {
        const length = Math.hypot(bx - ax, bz - az);
        const bays = Math.max(1, Math.round(length / BAY_WIDTH));
        return Array.from({ length: bays }, (_, bay) => bay)
          .filter((bay) => (wall + bay) % 2 === 1)
          .map((bay) => {
            const share = (bay + 0.5) / bays;
            return {
              x: ax + (bx - ax) * share,
              z: az + (bz - az) * share,
              width: length / bays
            };
          });
      })
    );
}

function createMeshData() {
  return { positions: [], uvs: [], colours: [] };
}

function addPoint(data, x, y, z, u, v, colour) {
  data.positions.push(x, y, z);
  data.uvs.push(u, v);
  data.colours.push(colour.r, colour.g, colour.b);
}

// `tileBays` and `tileFloors` are how much wall the texture shows in one repeat.
function addWalls(data, corners, { bottom, top, floors, tileBays, tileFloors, colour }) {
  getWalls(corners).forEach(([[ax, az], [bx, bz]], i) => {
    const bays = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / BAY_WIDTH));
    const uStart = i / tileBays;
    const uEnd = uStart + bays / tileBays;
    const vEnd = floors / tileFloors;
    const points = [
      [ax, bottom, az, uStart, 0],
      [bx, bottom, bz, uEnd, 0],
      [bx, top, bz, uEnd, vEnd],
      [ax, top, az, uStart, vEnd]
    ];
    for (const index of [0, 1, 2, 0, 2, 3]) addPoint(data, ...points[index], colour);
  });
}

function addRoof(data, corners, y) {
  const points = corners.map(([x, z]) => new THREE.Vector2(x, -z));
  for (const index of THREE.ShapeUtils.triangulateShape(points, []).flat()) {
    const [x, z] = corners[index];
    addPoint(data, x, y, z, 0, 0, ROOF_COLOUR);
  }
}

function createMesh({ positions, uvs, colours }, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function createShells(buildings, materials) {
  const ground = createMeshData();
  const upper = createMeshData();
  const roof = createMeshData();
  for (const building of buildings) {
    const { corners, upperLevels, isResidential, groundHeight, top, colour } = building;
    addRoof(roof, corners, top);
    if (isResidential) {
      addWalls(upper, corners, {
        bottom: 0,
        top,
        floors: upperLevels + 1,
        tileBays: UPPER_BAYS,
        tileFloors: UPPER_FLOORS,
        colour
      });
      continue;
    }
    addWalls(ground, corners, {
      bottom: 0,
      top: groundHeight,
      floors: 1,
      tileBays: GROUND_BAYS,
      tileFloors: 1,
      colour
    });
    if (upperLevels > 0) {
      addWalls(upper, corners, {
        bottom: groundHeight,
        top,
        floors: upperLevels,
        tileBays: UPPER_BAYS,
        tileFloors: UPPER_FLOORS,
        colour
      });
    }
  }
  return [
    createMesh(ground, materials.ground),
    createMesh(upper, materials.upper),
    createMesh(roof, materials.roof)
  ];
}

function createDetails(plan, isNearStreet, random) {
  const { corners, area, upperLevels, groundHeight, top } = plan;
  const floors = Array.from({ length: upperLevels }, (_, i) => ({
    floorY: groundHeight + i * FLOOR_HEIGHT,
    ceilingY: groundHeight + (i + 1) * FLOOR_HEIGHT
  }));
  const details = [createRoofDetails(corners, area, top, random)];
  for (const [start, end] of getWalls(corners)) {
    details.push(createParapet(start, end, top));
    // Walls hidden behind the street are left plain.
    if (isNearStreet((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)) {
      details.push(
        createWallDetails(start, end, { floors, bayWidth: BAY_WIDTH, random })
      );
    }
  }
  return details;
}

let sharedMaterials = null;

// The materials of all buildings, on every road. They are shared to save memory on phones.
function getBuildingMaterials() {
  sharedMaterials ??= {
    facade: createFacadeMaterials(),
    detail: createDetailMaterials()
  };
  return sharedMaterials;
}

// `replaced` lists the plans that have a model of their own, so they are not drawn here.
export function createBuildings(plans, road, lanes, replaced = []) {
  const random = createRandom(DETAIL_SEED);
  const materials = getBuildingMaterials();

  const isNearStreet = (x, z) =>
    Math.abs(road.nearest(x, z).offset) < DETAILED_WALL_OFFSET ||
    isNearLane(lanes, x, z, DETAILED_LANE_GAP);

  const group = new THREE.Group();
  for (const nearby of groupByArea(plans)) {
    const isDrawn = (plan) => !replaced.includes(plan);
    // Skipped plans still use up their random numbers, or every building after them would change.
    const details = nearby.flatMap((plan) => {
      const planDetails = createDetails(plan, isNearStreet, random);
      return isDrawn(plan) ? planDetails : [];
    });
    group.add(
      ...createShells(nearby.filter(isDrawn), materials.facade),
      mergeParts(materials.detail, details)
    );
  }
  return group;
}
