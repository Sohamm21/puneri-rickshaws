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
import { markWall, WALL_KINDS } from './wallWear.js';

const SEED = 1885;
const DETAIL_SEED = 1886;
const GROUND_FLOOR_HEIGHT = 3.9;
const FLOOR_HEIGHT = 3.1;
const BAY_WIDTH = 3.6;
const SMALL_BUILDING_AREA = 90;
const DETAILED_WALL_OFFSET = 26;
const DETAILED_LANE_GAP = 7;
const BRICK = { colour: 0x9c5a41, kind: WALL_KINDS.brick };
const STONE = { colour: 0x77736b, kind: WALL_KINDS.stone };
const paint = (colour) => ({ colour, kind: WALL_KINDS.painted });
// Faded paint, and a few walls that nobody plastered.
const SHOP_WALLS = [
  ...[0xdfcfa4, 0xd3aa98, 0xdedbd0, 0xb5c4a4, 0xddc887, 0xc6bcab, 0xb0bec4, 0xd0a27c].map(
    paint
  ),
  BRICK
];
const HOME_WALLS = [
  ...[0xe0ce9b, 0xd2a491, 0xb3c5ab, 0xe0dccf, 0xdcc27c, 0xadbfc8, 0xd6b79c].map(paint),
  BRICK,
  STONE
];
const TRIM_COLOUR = new THREE.Color(0xcfc6b6);
const TRIM_SHARE = 0.6;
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
  const walls = isResidential ? HOME_WALLS : SHOP_WALLS;
  const { colour, kind } = walls[Math.floor(random() * walls.length)];
  return {
    outline,
    // Walls face outwards only when the corners run anticlockwise.
    corners: area > 0 ? outline : [...outline].reverse(),
    area: Math.abs(area),
    upperLevels,
    isResidential,
    groundHeight,
    top: groundHeight + upperLevels * FLOOR_HEIGHT,
    colour: new THREE.Color(colour),
    wallKind: kind,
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
  return { positions: [], uvs: [], colours: [], faces: [] };
}

function addPoint(data, x, y, z, u, v, colour, face = [0, WALL_KINDS.none]) {
  data.positions.push(x, y, z);
  data.uvs.push(u, v);
  data.colours.push(colour.r, colour.g, colour.b);
  data.faces.push(...face);
}

// `tileBays` and `tileFloors` are how much wall the texture shows in one repeat.
function addWalls(
  data,
  corners,
  { bottom, top, floors, tileBays, tileFloors, colour, wallKind }
) {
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
    for (const index of [0, 1, 2, 0, 2, 3]) {
      addPoint(data, ...points[index], colour, [top, wallKind]);
    }
  });
}

function addRoof(data, corners, y) {
  const points = corners.map(([x, z]) => new THREE.Vector2(x, -z));
  for (const index of THREE.ShapeUtils.triangulateShape(points, []).flat()) {
    const [x, z] = corners[index];
    addPoint(data, x, y, z, 0, 0, ROOF_COLOUR);
  }
}

function createMesh({ positions, uvs, colours, faces }, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute('wallFace', new THREE.Float32BufferAttribute(faces, 2));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function createShells(buildings, materials) {
  const ground = createMeshData();
  const upper = createMeshData();
  const roof = createMeshData();
  for (const building of buildings) {
    const { corners, upperLevels, isResidential, groundHeight, top } = building;
    const { colour, wallKind } = building;
    addRoof(roof, corners, top);
    if (isResidential) {
      addWalls(upper, corners, {
        bottom: 0,
        top,
        floors: upperLevels + 1,
        tileBays: UPPER_BAYS,
        tileFloors: UPPER_FLOORS,
        colour,
        wallKind
      });
      continue;
    }
    addWalls(ground, corners, {
      bottom: 0,
      top: groundHeight,
      floors: 1,
      tileBays: GROUND_BAYS,
      tileFloors: 1,
      colour,
      wallKind
    });
    if (upperLevels > 0) {
      addWalls(upper, corners, {
        bottom: groundHeight,
        top,
        floors: upperLevels,
        tileBays: UPPER_BAYS,
        tileFloors: UPPER_FLOORS,
        colour,
        wallKind
      });
    }
  }
  return [
    createMesh(ground, materials.ground),
    createMesh(upper, materials.upper),
    createMesh(roof, materials.roof)
  ];
}

// Gives the plastered parts of some details a colour and what they are made of. Returns the details.
function paintDetails(details, colour, kind) {
  for (const geometry of details.concrete ?? []) {
    const { count } = geometry.attributes.position;
    const colours = Array.from({ length: count }, () => colour.toArray()).flat();
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    markWall(geometry, kind);
  }
  return details;
}

function createDetails(plan, isNearStreet, random) {
  const { corners, area, upperLevels, groundHeight, top, colour, wallKind } = plan;
  const trim = colour.clone().lerp(TRIM_COLOUR, TRIM_SHARE);
  const floors = Array.from({ length: upperLevels }, (_, i) => ({
    floorY: groundHeight + i * FLOOR_HEIGHT,
    ceilingY: groundHeight + (i + 1) * FLOOR_HEIGHT
  }));
  const details = [
    paintDetails(
      createRoofDetails(corners, area, top, random),
      colour,
      WALL_KINDS.painted
    )
  ];
  for (const [start, end] of getWalls(corners)) {
    details.push(paintDetails(createParapet(start, end, top), colour, wallKind));
    // Walls hidden behind the street are left plain.
    if (isNearStreet((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)) {
      details.push(
        paintDetails(
          createWallDetails(start, end, { floors, bayWidth: BAY_WIDTH, random }),
          trim,
          WALL_KINDS.painted
        )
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
