import * as THREE from 'three';
import { patientPause } from '../../patientPause.js';
import { isNearLane } from '../../../shared/street/lanes.js';
import { createRandom } from '../../../shared/random.js';
import { groupByArea, mergeParts } from '../../geometry.js';
import {
  BALCONIES,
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
import { createLivedInView } from './livedInDetails.js';
import { markWall, WALL_KINDS } from './wallWear.js';

const SEED = 1885;
const DETAIL_SEED = 1886;
const LOOK_SEED = 1887;
const GROUND_FLOOR_HEIGHT = 3.9;
const FLOOR_HEIGHT = 3.1;
const BAY_WIDTH = 3.6;
// Homes and offices have their windows closer together or further apart than the shops below.
const UPPER_BAY_WIDTHS = [2.9, 3.3, 3.6, 4.2];
const PILLAR_CHANCE = 0.55;
// Some buildings have a top floor that stands back behind a terrace, by this many metres.
const TERRACE = { chance: 0.35, depth: 2.8, minLevels: 3, minSide: 8.5 };
// How much lighter or darker than its neighbours a wall of the same paint can be.
const PAINT_AGE = 0.12;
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
  return 2 + Math.floor(random() * 5);
}

// Says whether the top floor can stand back, which takes a plain block with room for it.
function canHaveTerrace(outline, upperLevels) {
  return (
    outline.length === 4 &&
    upperLevels >= TERRACE.minLevels &&
    getWalls(outline).every(
      ([[ax, az], [bx, bz]]) => Math.hypot(bx - ax, bz - az) > TERRACE.minSide
    )
  );
}

// How one building differs from the next. It has its own random numbers, so that heights and colours
// do not depend on it.
function chooseLook(outline, upperLevels, random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  return {
    bayWidth: pick(UPPER_BAY_WIDTHS),
    balconies: pick(BALCONIES),
    hasPillars: random() < PILLAR_CHANCE,
    paintAge: 1 + (random() - 0.5) * PAINT_AGE,
    hasTerrace: random() < TERRACE.chance && canHaveTerrace(outline, upperLevels)
  };
}

function planBuilding({ outline, levels, isResidential = false }, random, lookRandom) {
  const area = signedArea(outline);
  const upperLevels = chooseLevels(levels, Math.abs(area), random) - 1;
  // Homes have windows on the ground floor instead of tall shopfronts.
  const groundHeight = isResidential ? FLOOR_HEIGHT : GROUND_FLOOR_HEIGHT;
  const walls = isResidential ? HOME_WALLS : SHOP_WALLS;
  const { colour, kind } = walls[Math.floor(random() * walls.length)];
  const look = chooseLook(outline, upperLevels, lookRandom);
  return {
    outline,
    look,
    // Walls face outwards only when the corners run anticlockwise.
    corners: area > 0 ? outline : [...outline].reverse(),
    area: Math.abs(area),
    upperLevels,
    isResidential,
    groundHeight,
    top: groundHeight + upperLevels * FLOOR_HEIGHT,
    colour: new THREE.Color(colour).multiplyScalar(look.paintAge),
    wallKind: kind,
    x: outline[0][0],
    z: outline[0][1]
  };
}

export function planBuildings(buildings) {
  const random = createRandom(SEED);
  const lookRandom = createRandom(LOOK_SEED);
  return buildings.map((building) => planBuilding(building, random, lookRandom));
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
  { bottom, top, floors, tileBays, tileFloors, bayWidth = BAY_WIDTH, colour, wallKind }
) {
  getWalls(corners).forEach(([[ax, az], [bx, bz]], i) => {
    const bays = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / bayWidth));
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

// The corners of the top floor behind a terrace.
function moveInwards(corners, depth) {
  const x = corners.reduce((sum, corner) => sum + corner[0], 0) / corners.length;
  const z = corners.reduce((sum, corner) => sum + corner[1], 0) / corners.length;
  return corners.map(([cornerX, cornerZ]) => {
    const share = 1 - depth / Math.hypot(cornerX - x, cornerZ - z);
    return [x + (cornerX - x) * share, z + (cornerZ - z) * share];
  });
}

// The parts of a building above its shops, from the bottom up, as { corners, bottom, top, floors }.
function getStoreys({ corners, upperLevels, isResidential, groundHeight, top, look }) {
  const bottom = isResidential ? 0 : groundHeight;
  const floors = upperLevels + (isResidential ? 1 : 0);
  if (!look.hasTerrace) return [{ corners, bottom, top, floors }];
  const terrace = top - FLOOR_HEIGHT;
  return [
    { corners, bottom, top: terrace, floors: floors - 1 },
    { corners: moveInwards(corners, TERRACE.depth), bottom: terrace, top, floors: 1 }
  ];
}

function createShells(buildings, materials) {
  const ground = createMeshData();
  const upper = createMeshData();
  const roof = createMeshData();
  for (const building of buildings) {
    const { corners, isResidential, groundHeight, colour, wallKind, look } = building;
    if (!isResidential) {
      addWalls(ground, corners, {
        bottom: 0,
        top: groundHeight,
        floors: 1,
        tileBays: GROUND_BAYS,
        tileFloors: 1,
        colour,
        wallKind
      });
    }
    for (const storey of getStoreys(building)) {
      addRoof(roof, storey.corners, storey.top);
      if (storey.floors === 0) continue;
      addWalls(upper, storey.corners, {
        ...storey,
        tileBays: UPPER_BAYS,
        tileFloors: UPPER_FLOORS,
        bayWidth: look.bayWidth,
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
  const { area, upperLevels, groundHeight, top, colour, wallKind, look } = plan;
  const trim = colour.clone().lerp(TRIM_COLOUR, TRIM_SHARE);
  const [body, penthouse] = getStoreys(plan);
  const floors = Array.from({ length: upperLevels - (penthouse ? 1 : 0) }, (_, i) => ({
    floorY: groundHeight + i * FLOOR_HEIGHT,
    ceilingY: groundHeight + (i + 1) * FLOOR_HEIGHT
  }));
  const details = [
    paintDetails(
      createRoofDetails(plan.corners, area, top, random),
      colour,
      WALL_KINDS.painted
    )
  ];
  for (const [start, end] of penthouse ? getWalls(penthouse.corners) : []) {
    details.push(paintDetails(createParapet(start, end, top), colour, wallKind));
  }
  for (const [start, end] of getWalls(body.corners)) {
    details.push(paintDetails(createParapet(start, end, body.top), colour, wallKind));
    // Walls hidden behind the street are left plain.
    if (isNearStreet((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)) {
      details.push(
        paintDetails(
          createWallDetails(start, end, { floors, top: body.top, look, random }),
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

// Builds one stretch of the street at a time, with a pause after each. `replaced` lists the plans that have a model of
// their own, so they are not drawn here.
export async function createBuildings(plans, road, lanes, replaced = []) {
  const random = createRandom(DETAIL_SEED);
  const materials = getBuildingMaterials();

  const isNearStreet = (x, z) =>
    Math.abs(road.nearest(x, z).offset) < DETAILED_WALL_OFFSET ||
    isNearLane(lanes, x, z, DETAILED_LANE_GAP);

  const group = new THREE.Group();
  const livedIn = [];
  for (const nearby of groupByArea(plans)) {
    const isDrawn = (plan) => !replaced.includes(plan);
    // Skipped plans still use up their random numbers, or every building after them would change.
    const details = nearby.flatMap((plan) => {
      const planDetails = createDetails(plan, isNearStreet, random);
      if (!isDrawn(plan)) return [];
      for (const { livedIn: things } of planDetails) {
        if (things) livedIn.push({ x: plan.x, z: plan.z, details: things });
      }
      return planDetails;
    });
    group.add(
      ...createShells(nearby.filter(isDrawn), materials.facade),
      mergeParts(materials.detail, details)
    );
    await patientPause();
  }
  group.add(createLivedInView(livedIn));
  return group;
}
