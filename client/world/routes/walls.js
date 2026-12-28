import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { isInsideOutline } from '../../../shared/street/outlines.js';
import { getGateRanges, traceGrounds } from '../../../shared/street/routeLandmarks.js';
import { HEDGE_LENGTH, invertRanges } from '../../../shared/street/streetLayout.js';
import { createInstances, groupByArea, mergeColoured } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { createBarricade, createBollard } from '../street/furniture.js';
import { createHedge } from '../street/hedges.js';
import { buildRun, WALL_COLOURS, WALL_STYLES } from '../street/laneWalls.js';
import { createLeafTexture } from '../street/leafTextures.js';
import { createNearbyOnly } from '../street/nearbyOnly.js';
import { getCharacter } from './characters.js';
import { createOutlineIndex } from './outlineIndex.js';
import { wearWalls } from '../street/wallWear.js';
import { findBehindWall } from './plots.js';
import { createRoadCheck } from './roadCheck.js';

const SEED = 1857;
// Metres of wall that are drawn as one, so that what is out of sight costs nothing.
const PIECE = 48;
const POINT_SPACING = 2;
const LEAST_WALL = 3;
const ROOM_BESIDE_SHOP = 0.8;
const BOLLARD_SPACING = 4;
// Metres from which these are drawn.
const BOLLARD_DISTANCE = 90;
const BUSH_DISTANCE = 110;
// An end is closed with barricades, and a gap that is too narrow for one with a bit of wall.
const BARRICADE = { spacing: 2.2, leastLength: 3 };
const BUSH = { spacing: 5.5, scale: [2.6, 4.2], growth: 0.25, room: 0.8 };
// Tall bushes where no building hides the open land behind the wall.
const SCREEN = { seen: 30, offsets: [7, 12], scale: 6.5, spacing: 6 };

// The parts of a wall that stay open in front of shops, and the closed ones between them, as
// { from, to } along the route.
function splitWall(route, { side, from, to }, shops) {
  const open = [];
  const fronts = shops
    .filter((shop) => shop.route === route && shop.wallSide === side)
    .map(({ along, width }) => ({
      from: Math.max(from, along - width / 2 - ROOM_BESIDE_SHOP),
      to: Math.min(to, along + width / 2 + ROOM_BESIDE_SHOP)
    }))
    .filter((front) => front.to > front.from)
    .sort((a, b) => a.from - b.from);
  for (const front of fronts) {
    const previous = open.at(-1) ?? { from, to: from };
    const { openGap = 0 } = getCharacter(route, side, front.from);
    if (front.from - previous.to < Math.max(openGap, LEAST_WALL)) {
      if (open.length === 0) open.push(previous);
      previous.to = Math.max(previous.to, front.to);
    } else {
      open.push({ ...front });
    }
  }
  const last = open.at(-1);
  if (last && to - last.to < LEAST_WALL) last.to = to;
  return { open, closed: invertRanges(open, from, to) };
}

// Cuts a closed part into pieces of one character each that are short enough to draw on their own.
function cutPieces(route, side, { from, to }) {
  const pieces = [];
  let start = from;
  for (let along = from; along < to; along += POINT_SPACING) {
    const character = getCharacter(route, side, along);
    const next = Math.min(to, along + POINT_SPACING);
    const isDone =
      next === to ||
      getCharacter(route, side, next) !== character ||
      (next - start >= PIECE && to - next > LEAST_WALL);
    if (!isDone) continue;
    pieces.push({ from: start, to: next, character });
    start = next;
  }
  return pieces;
}

function tracePoints({ path, halfWidth }, side, { from, to }) {
  const count = Math.max(1, Math.ceil((to - from) / POINT_SPACING));
  return Array.from({ length: count + 1 }, (_, i) => {
    const { x, z } = path.at(from + ((to - from) * i) / count, side * halfWidth);
    return [x, z];
  });
}

// Places in a row along a line from one [x, z] to another, turned to stand across it.
function placeAlongLine([[fromX, fromZ], [x, z]], spacing) {
  const count = Math.max(1, Math.round(Math.hypot(x - fromX, z - fromZ) / spacing));
  return Array.from({ length: count }, (_, i) => {
    const share = (i + 0.5) / count;
    return {
      x: fromX + (x - fromX) * share,
      z: fromZ + (z - fromZ) * share,
      yaw: Math.atan2(-(z - fromZ), x - fromX)
    };
  });
}

// Bushes just behind a piece of wall, and a thick row of them where nothing else is behind it.
function placeBushes(route, side, { from, to, character }, { index, isFree, random }) {
  const { path, halfWidth } = route;
  const bushes = [];
  const add = (along, behind, scale) => {
    const place = path.at(along, side * (halfWidth + behind));
    if (isFree(place, scale)) bushes.push({ ...place, scale });
  };
  character.bushes.forEach((behind, row) => {
    for (let along = from + 2; along < to - 1; along += BUSH.spacing) {
      const [least, most] = BUSH.scale;
      const scale = (least + random() * (most - least)) * (1 + row * BUSH.growth);
      add(along + random() * 2, behind + random() * 0.6, scale);
    }
  });
  for (let along = from; along < to; along += SCREEN.spacing) {
    if (findBehindWall(index, route, side, along, SCREEN.seen)) continue;
    for (const [i, behind] of SCREEN.offsets.entries()) {
      add(along + i * 3, behind + random() * 2, SCREEN.scale);
    }
  }
  return bushes;
}

// One mesh for each stretch of wall. All of them share a material.
function createWallMeshes(pieces) {
  const group = new THREE.Group();
  let material = null;
  for (const nearby of groupByArea(pieces)) {
    const parts = nearby.flatMap((piece) => piece.parts);
    const mesh = mergeColoured(WALL_COLOURS, parts, 1).children[0];
    material ??= wearWalls(chooseScan(mesh.material, 'plaster'));
    material.side = THREE.DoubleSide;
    mesh.material = material;
    group.add(mesh);
  }
  return group;
}

// What closes the edges of the routes, exactly where streetColliders.js has its walls: bollards in
// front of `shops`, compound walls elsewhere, and barricades across the ends. Bushes grow behind the
// walls, beside the `buildings`, which are all that can be seen from there.
export function createRouteWalls(map, buildings, shops) {
  const random = createRandom(SEED);
  const index = createOutlineIndex();
  buildings.forEach(index.add);
  const isRoadNear = createRoadCheck(map);
  // Hedges point along their road, so half their width is what has to be free.
  const grounds = map.network.routes.flatMap(traceGrounds);
  const isFree = ({ x, z, yaw }, scale) => {
    const reach = (HEDGE_LENGTH / 2) * scale;
    return [-1, 0, 1].every((end) => {
      const endX = x + Math.sin(yaw) * reach * end;
      const endZ = z + Math.cos(yaw) * reach * end;
      if (isRoadNear(endX, endZ, BUSH.room)) return false;
      return !grounds.some((outline) => isInsideOutline(outline, endX, endZ));
    });
  };

  const pieces = [];
  const bollards = [];
  const barricades = [];
  const bushes = [];
  const addWall = (points, character) => {
    const parts = [];
    const { walls: styles, gateChance } = character;
    buildRun(points, random, parts, [], { styles, endStyles: styles, gateChance });
    pieces.push({ x: points[0][0], z: points[0][1], parts });
  };

  for (const route of map.network.routes) {
    const { path, halfWidth, walls, caps } = route;
    const parts = walls.flatMap(({ side, from, to }) =>
      invertRanges(getGateRanges(route, side), from, to).map((part) => ({
        side,
        ...part
      }))
    );
    for (const wall of parts) {
      const { side } = wall;
      const { open, closed } = splitWall(route, wall, shops);
      for (const { from, to } of open) {
        const count = Math.max(1, Math.round((to - from) / BOLLARD_SPACING));
        for (let i = 0; i < count; i++) {
          const along = from + ((i + 0.5) * (to - from)) / count;
          bollards.push(path.at(along, side * halfWidth));
        }
      }
      for (const piece of closed.flatMap((part) => cutPieces(route, side, part))) {
        addWall(tracePoints(route, side, piece), piece.character);
        bushes.push(...placeBushes(route, side, piece, { index, isFree, random }));
      }
    }
    for (const { line } of caps) {
      const [[fromX, fromZ], [x, z]] = line;
      if (Math.hypot(x - fromX, z - fromZ) >= BARRICADE.leastLength) {
        barricades.push(...placeAlongLine(line, BARRICADE.spacing));
      } else {
        addWall(line, { walls: [WALL_STYLES[0]], gateChance: 0 });
      }
    }
  }

  return new THREE.Group().add(
    createWallMeshes(pieces),
    createNearbyOnly(
      [...createInstances(createBollard(), bollards).children],
      BOLLARD_DISTANCE
    ),
    createInstances(createBarricade(), barricades),
    createNearbyOnly(
      [...createInstances(createHedge(createLeafTexture()), bushes).children],
      BUSH_DISTANCE
    )
  );
}
