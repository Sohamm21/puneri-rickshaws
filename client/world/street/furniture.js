import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { invertRanges, signedOffset } from '../../../shared/map/streetLayout.js';
import { CAMPUSES } from '../../../shared/map/fcRoadPlaces.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { pole } from './pole.js';
import { createVariants } from './variants.js';

const STALL_COLOURS = [0x2f62a0, 0xa83a48, 0x3f7a52, 0xc9a45c];
const BOLLARD_SPACING = 4;
const BARRICADE_SPACING = 2.2;

const GOODS = ['goodsRed', 'goodsBlue', 'goodsYellow', 'goodsPale'];

// Clothes hang from the canopy frame, over a table piled with more.
function createStall(colour) {
  const posts = [-1, 1].flatMap((x) =>
    [-1, 1].map((z) => pole([x * 0.6, 0, z * 1.05], [x * 0.6, 2.3, z * 1.05], 0.025))
  );
  const stall = {
    canopy: [
      new THREE.BoxGeometry(1.8, 0.04, 2.6).rotateZ(0.14).translate(0, 2.33, 0),
      box(0.03, 0.22, 2.6, 0.88, 2.34, 0)
    ],
    wood: [...posts, box(1, 0.7, 2, 0.05, 0.35, 0)]
  };
  GOODS.forEach((name, i) => {
    const along = (i - 1.5) * 0.5;
    stall[name] = [
      box(0.08, 0.8, 0.2, -0.5, 1.65, along - 0.12),
      box(0.08, 0.65, 0.2, -0.5, 1.72, along + 0.12),
      box(0.7, 0.16, 0.44, 0.1, 0.78, along)
    ];
  });
  const colours = {
    canopy: colour,
    wood: 0x6a5138,
    goodsRed: 0xa8352f,
    goodsBlue: 0x33507c,
    goodsYellow: 0xc79a3a,
    goodsPale: 0xd9cfc0
  };
  return mergeColoured(colours, [stall]);
}

function createBollard() {
  return mergeColoured({ post: 0x222425, band: 0xa33a2c }, [
    {
      post: [new THREE.CylinderGeometry(0.08, 0.09, 0.8, 6).translate(0, 0.4, 0)],
      band: [new THREE.CylinderGeometry(0.092, 0.092, 0.1, 6).translate(0, 0.68, 0)]
    }
  ]);
}

// Yellow police barricade, used wherever the playable street ends.
function createBarricade() {
  const legs = [-0.95, 0.95].flatMap((x) => [
    pole([x, 0, -0.3], [x, 1.15, 0], 0.03),
    pole([x, 0, 0.3], [x, 1.15, 0], 0.03)
  ]);
  return mergeColoured({ yellow: 0xe0b010, blue: 0x1c3f86 }, [
    {
      yellow: [
        box(2.05, 0.32, 0.05, 0, 0.98, 0),
        box(2.05, 0.2, 0.05, 0, 0.45, 0),
        ...legs
      ],
      blue: [box(1.2, 0.18, 0.06, 0, 0.98, 0)]
    }
  ]);
}

function placeInRow(road, side, { from, to }, spacing) {
  const count = Math.max(1, Math.round((to - from) / spacing));
  const offset = signedOffset(side, STREET.boundaryOffset);
  return Array.from({ length: count }, (_, i) => {
    const { x, z, yaw } = road.at(from + ((i + 0.5) * (to - from)) / count, offset);
    return { x, z, yaw: yaw + Math.PI / 2 };
  });
}

function placeEdges(road, mouths, lanes) {
  const bollards = [];
  const barricades = [];
  for (const side of ['west', 'east']) {
    const walls = CAMPUSES.filter((campus) => campus.side === side);
    const taken = [...mouths[side], ...walls].sort((a, b) => a.from - b.from);
    for (const range of invertRanges(taken, STREET.startDistance, STREET.endDistance)) {
      bollards.push(...placeInRow(road, side, range, BOLLARD_SPACING));
    }
  }
  for (const distance of [STREET.startDistance, STREET.endDistance]) {
    for (let offset = -8.2; offset < 9; offset += BARRICADE_SPACING) {
      barricades.push(road.at(distance, offset));
    }
  }
  for (const { path, end, halfWidth } of lanes) {
    if (end === null) continue;
    const count = Math.round((halfWidth * 2) / BARRICADE_SPACING);
    for (let i = 0; i < count; i++) {
      barricades.push(path.at(end, (i - (count - 1) / 2) * BARRICADE_SPACING));
    }
  }
  return { bollards, barricades };
}

export function createFurniture(road, { mouths, stalls }, lanes) {
  const { bollards, barricades } = placeEdges(road, mouths, lanes);
  const stallPlacements = stalls.map((stall) => ({
    ...stall,
    y: STREET.footpathHeight,
    yaw: stall.side === 'east' ? stall.yaw + Math.PI : stall.yaw
  }));

  const group = new THREE.Group();
  group.add(
    createInstances(createBollard(), bollards),
    createInstances(createBarricade(), barricades),
    ...createVariants(STALL_COLOURS, stallPlacements, (colour, placements) =>
      createInstances(createStall(colour), placements)
    )
  );
  return group;
}

export function createSignPosts(signs) {
  const posts = mergeColoured({ metal: 0x6d7276 }, [
    { metal: [-1, 1].map((side) => pole([side, 0, -0.06], [side, 2.85, -0.06], 0.04)) }
  ]);
  return createInstances(
    posts,
    signs.map(({ x, z, yaw }) => ({ x, z, yaw }))
  );
}
