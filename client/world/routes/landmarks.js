import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { placeOnWall } from '../street/frontages.js';
import { createNearbyOnly } from '../street/nearbyOnly.js';
import { createSigns, SIGN_ASPECT } from '../street/signs.js';
import { createOutlineIndex } from './outlineIndex.js';
import { findBehindWall } from './plots.js';

// Metres from which gates are drawn.
const GATE_DISTANCE = 160;
const COLOURS = { stone: 0x8f8778, coping: 0xb3ab9b, iron: 0x23302a, sheet: 0x55585a };
const PILLAR = { size: 0.8, height: 3.2 };
// From the wall to the middle of the pillars, which stay behind it.
const FROM_WALL = 0.45;
const LEAF_HEIGHT = 2.1;
const BAR_SPACING = 0.32;
// The boards over a gate are as wide as it, up to this.
const BOARD_WIDTH = 7.5;
// Signs on buildings: how far behind the wall the building may be, and where they hang.
const SIGN = { depth: 22, mostHeight: 8, belowTop: 1.4, fromWall: 0.18 };

// The middle of a gate, turned to face the road.
function getGatePlace({ path, halfWidth }, { side, along }) {
  const { x, z } = path.at(along, side * (halfWidth + FROM_WALL));
  const road = path.at(along);
  return { x, z, yaw: Math.atan2(road.x - x, road.z - z) };
}

// How wide the name board over a gate is, and how high its middle.
function planBoard({ gateWidth }) {
  const width = Math.min(BOARD_WIDTH, gateWidth);
  return { y: PILLAR.height + 0.2 + width / SIGN_ASPECT / 2, width };
}

// A closed iron gate between two pillars, and the sheet that carries its name board. The middle of the gate is
// at the origin and its front looks along z.
function createGate(landmark) {
  const { gateWidth } = landmark;
  const { size, height } = PILLAR;
  const pillarX = (gateWidth - size) / 2;
  const inner = gateWidth - size * 2;
  const count = Math.round(inner / BAR_SPACING);
  const board = planBoard(landmark);
  const boardHeight = board.width / SIGN_ASPECT;
  return mergeColoured(COLOURS, [
    {
      stone: [-1, 1].map((end) => box(size, height, size, end * pillarX, height / 2, 0)),
      coping: [box(gateWidth + 0.1, 0.2, size + 0.1, 0, height + 0.1, 0)],
      iron: [
        ...Array.from({ length: count - 1 }, (_, i) =>
          box(0.04, LEAF_HEIGHT, 0.04, ((i + 1) / count - 0.5) * inner, 1.15, 0)
        ),
        ...[0.25, 1.2, 2.1].map((y) => box(inner, 0.07, 0.07, 0, y, 0)),
        // Where the two leaves meet.
        box(0.14, LEAF_HEIGHT, 0.09, 0, 1.15, 0)
      ],
      sheet: [box(board.width + 0.12, boardHeight + 0.12, 0.1, 0, board.y, 0)]
    }
  ]);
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
      const { y, width } = planBoard(landmark);
      return {
        ...text,
        x: x + Math.sin(yaw) * 0.08,
        z: z + Math.cos(yaw) * 0.08,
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

// The famous places along the routes: their gates and names. `plans` are the other
// buildings along the routes.
export function createRouteLandmarks(map, plans) {
  const group = new THREE.Group();
  for (const route of map.network.routes) {
    for (const landmark of route.landmarks ?? []) {
      if (!landmark.gateWidth) continue;
      const gate = createGate(landmark);
      gate.children.forEach(({ material }) => chooseScan(material, 'plaster'));
      group.add(putNearby(gate, getGatePlace(route, landmark), GATE_DISTANCE));
    }
  }
  const signs = placeLandmarkSigns(map, plans);
  if (signs.length > 0) group.add(createSigns(signs));
  return group;
}
