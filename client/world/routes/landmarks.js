import * as THREE from 'three';
import { getMapModels } from '../../maps/index.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { placeOnWall } from '../street/frontages.js';
import { createHedge } from '../street/hedges.js';
import { createLeafTexture } from '../street/leafTextures.js';
import { createNearbyOnly } from '../street/nearbyOnly.js';
import { createSigns, SIGN_ASPECT } from '../street/signs.js';
import { createOutlineIndex } from './outlineIndex.js';
import { findBehindWall } from './plots.js';

// Metres from which gates and modelled buildings are drawn.
const GATE_DISTANCE = 160;
const MODEL_DISTANCE = 230;
const COLOURS = { stone: 0x8f8778, coping: 0xb3ab9b, iron: 0x23302a, sheet: 0x55585a };
const PILLAR = { size: 0.8, height: 3.2 };
// From the wall to the middle of the pillars, which stay behind it.
const FROM_WALL = 0.45;
const LEAF_HEIGHT = 2.1;
const BAR_SPACING = 0.32;
// The boards over a gate are as wide as it, up to `width`. Those beside one stand above the wall.
const BOARD = { width: 7.5, besideWidth: 6, bottom: 1.95, room: 0.4 };
const BUSHES = { leastDepth: 20, spacing: 5, inset: 1.5, scale: 4.5, backScale: 7 };
// Signs on buildings: how far behind the wall the building may be, and where they hang.
const SIGN = { depth: 22, mostHeight: 8, belowTop: 1.4, fromWall: 0.18 };

// The middle of a gate, turned to face the road.
function getGatePlace({ path, halfWidth }, { side, along }) {
  const { x, z } = path.at(along, side * (halfWidth + FROM_WALL));
  const road = path.at(along);
  return { x, z, yaw: Math.atan2(road.x - x, road.z - z) };
}

// Where the middle of the name board is, seen from the middle of a gate, and how wide it is. A board beside
// the gate leaves the view of what is behind it free.
function planBoard({ gateWidth, boardSide }) {
  if (!boardSide) {
    const width = Math.min(BOARD.width, gateWidth);
    return { x: 0, y: PILLAR.height + 0.2 + width / SIGN_ASPECT / 2, width };
  }
  const { besideWidth: width, bottom } = BOARD;
  const x = boardSide * (gateWidth / 2 + BOARD.room + width / 2);
  return { x, y: bottom + width / SIGN_ASPECT / 2, width };
}

// A closed iron gate between two pillars, and the sheet that carries its name board. The middle of the gate is
// at the origin and its front looks along z.
function createGate(landmark) {
  const { gateWidth, boardSide } = landmark;
  const { size, height } = PILLAR;
  const pillarX = (gateWidth - size) / 2;
  const inner = gateWidth - size * 2;
  const count = Math.round(inner / BAR_SPACING);
  const board = planBoard(landmark);
  const boardHeight = board.width / SIGN_ASPECT;
  const caps = boardSide
    ? [-1, 1].map((end) =>
        box(size + 0.1, 0.2, size + 0.1, end * pillarX, height + 0.1, 0)
      )
    : [box(gateWidth + 0.1, 0.2, size + 0.1, 0, height + 0.1, 0)];
  const legs = boardSide
    ? [-1, 1].map((end) =>
        box(0.12, board.y, 0.12, board.x + end * board.width * 0.35, board.y / 2, -0.1)
      )
    : [];
  return mergeColoured(COLOURS, [
    {
      stone: [-1, 1].map((end) => box(size, height, size, end * pillarX, height / 2, 0)),
      coping: caps,
      iron: [
        ...Array.from({ length: count - 1 }, (_, i) =>
          box(0.04, LEAF_HEIGHT, 0.04, ((i + 1) / count - 0.5) * inner, 1.15, 0)
        ),
        ...[0.25, 1.2, 2.1].map((y) => box(inner, 0.07, 0.07, 0, y, 0)),
        // Where the two leaves meet.
        box(0.14, LEAF_HEIGHT, 0.09, 0, 1.15, 0),
        ...legs
      ],
      sheet: [box(board.width + 0.12, boardHeight + 0.12, 0.1, board.x, board.y, 0)]
    }
  ]);
}

// Bushes around the deep grounds of a landmark, which hide the open land beside and behind them.
function placeBushes({ path, halfWidth }, { side, grounds: { from, to, depth } }) {
  const { spacing, inset, scale } = BUSHES;
  const placeAt = (along, behind) => path.at(along, side * (halfWidth + behind));
  const beside = [from + inset, to - inset].flatMap((along) =>
    Array.from({ length: Math.floor(depth / spacing) }, (_, i) => {
      const place = placeAt(along, (i + 1) * spacing);
      return { ...place, yaw: place.yaw + Math.PI / 2, scale };
    })
  );
  const behind = Array.from({ length: Math.floor((to - from) / spacing) }, (_, i) => ({
    ...placeAt(from + (i + 0.5) * spacing, depth),
    scale: BUSHES.backScale
  }));
  return [...beside, ...behind];
}

// The sign on the wall of the building from the map behind a place, or null if there is none.
function placeWallSign(index, route, landmark) {
  const { side, along, signWidth, signHeight = SIGN.mostHeight } = landmark;
  const frontage = findBehindWall(index, route, side, along, SIGN.depth);
  if (!frontage) return null;
  const { x, z, yaw, wallTop, wallLength } = placeOnWall(frontage, signWidth);
  return {
    x: x + Math.sin(yaw) * SIGN.fromWall,
    z: z + Math.cos(yaw) * SIGN.fromWall,
    yaw,
    y: Math.min(signHeight, wallTop - SIGN.belowTop),
    width: Math.min(signWidth, wallLength)
  };
}

// The signs with the names of the landmarks of all routes, over their gates or on the `plans` of their
// buildings.
export function placeLandmarkSigns({ network }, plans) {
  const index = createOutlineIndex();
  plans.forEach(index.add);
  return network.routes.flatMap((route) =>
    (route.landmarks ?? []).flatMap((landmark) => {
      const { name, marathi, colour, gateWidth } = landmark;
      const text = { name, marathi, colour, isEnglishFirst: true };
      if (!gateWidth) {
        const place = placeWallSign(index, route, landmark);
        return place ? [{ ...text, ...place }] : [];
      }
      const { x, z, yaw } = getGatePlace(route, landmark);
      const { x: across, y, width } = planBoard(landmark);
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      return {
        ...text,
        x: x + cos * across + sin * 0.08,
        z: z - sin * across + cos * 0.08,
        yaw,
        y,
        width
      };
    })
  );
}

// Moves a group to a place and leaves it out where it is too far away to matter.
function putNearby(group, { x, z, yaw }, distance) {
  const nearby = createNearbyOnly([...group.children], distance);
  nearby.position.set(x, 0, z);
  nearby.rotation.y = yaw;
  return nearby;
}

// The famous places along the routes: their gates, names and modelled buildings. `plans` are the other
// buildings along the routes.
export function createRouteLandmarks(map, plans) {
  const group = new THREE.Group();
  const models = getMapModels(map.id).routeLandmarks;
  const bushes = [];
  for (const route of map.network.routes) {
    for (const landmark of route.landmarks ?? []) {
      const { name, gateWidth, hasOwnBuilding } = landmark;
      if (!gateWidth) continue;
      const place = getGatePlace(route, landmark);
      const gate = createGate(landmark);
      gate.children.forEach(({ material }) => chooseScan(material, 'plaster'));
      group.add(putNearby(gate, place, GATE_DISTANCE));
      if (hasOwnBuilding) {
        if (landmark.grounds?.depth > BUSHES.leastDepth)
          bushes.push(...placeBushes(route, landmark));
        group.add(putNearby(models[name].create(), place, MODEL_DISTANCE));
      }
    }
  }
  if (bushes.length > 0) {
    const hedges = createInstances(createHedge(createLeafTexture()), bushes);
    group.add(createNearbyOnly([...hedges.children], MODEL_DISTANCE));
  }
  const signs = placeLandmarkSigns(map, plans);
  if (signs.length > 0) group.add(createSigns(signs));
  return group;
}
