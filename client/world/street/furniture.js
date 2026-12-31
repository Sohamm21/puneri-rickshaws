import * as THREE from 'three';
import { createRoadHoardings, placeRoadBlocks } from './roadBlocks.js';
import { STREET } from '../../../shared/config.js';
import { invertRanges, signedOffset } from '../../../shared/street/streetLayout.js';
import { box, createInstances, mergeColoured } from '../../geometry.js';
import { pole } from './pole.js';
import { SIGN_ASPECT } from './signs.js';
import { createBusShelters } from './busShelters.js';
import { createPaanStalls } from './paanStalls.js';
import { createStallMaterial, createStalls } from './stalls.js';

// Metres that the posts of a street sign reach above its middle.
const POST_ABOVE_SIGN = 0.25;
const BOLLARD_SPACING = 4;
const BARRICADE_SPACING = 2.2;
const CORNER_POST = { height: 1.25, radius: 0.09, bands: 5 };

// A black post with a red band, for the edge of a footpath without a wall.
export function createBollard() {
  return mergeColoured({ post: 0x222425, band: 0xa33a2c }, [
    {
      post: [new THREE.CylinderGeometry(0.08, 0.09, 0.8, 6).translate(0, 0.4, 0)],
      band: [new THREE.CylinderGeometry(0.092, 0.092, 0.1, 6).translate(0, 0.68, 0)]
    }
  ]);
}

// Striped posts at both sides of every lane's mouth, so that it is seen from far away.
export function createCornerPosts(places) {
  const { height, radius } = CORNER_POST;
  const band = height / CORNER_POST.bands;
  const bands = Array.from({ length: CORNER_POST.bands }, (_, i) =>
    new THREE.CylinderGeometry(
      radius,
      radius,
      band,
      6,
      1,
      i < CORNER_POST.bands - 1
    ).translate(0, STREET.footpathHeight + (i + 0.5) * band, 0)
  );
  const post = mergeColoured({ yellow: 0xc99a1c, black: 0x1d1c1a }, [
    {
      yellow: bands.filter((_, i) => i % 2 === 0),
      black: bands.filter((_, i) => i % 2 === 1)
    }
  ]);
  return createInstances(post, places);
}

// Yellow police barricade, used wherever the playable street ends.
export function createBarricade() {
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

function placeEdges({ road, layout, lanes, places }) {
  const bollards = [];
  const barricades = placeRoadBlocks(road);
  for (const side of ['west', 'east']) {
    const walls = places.campuses.filter((campus) => campus.side === side);
    const taken = [...layout.mouths[side], ...walls].sort((a, b) => a.from - b.from);
    for (const range of invertRanges(taken, road.start, road.end)) {
      bollards.push(...placeInRow(road, side, range, BOLLARD_SPACING));
    }
  }
  const closedEnds = [
    ...(road.hasDeadEnds || road.openEnds.start ? [] : [road.start]),
    ...(road.hasDeadEnds || road.openEnds.end ? [] : [road.end])
  ];
  for (const distance of closedEnds) {
    // Traffic passes through the middle. Players are turned back by the signs beside it.
    for (const offset of [-8, -5.7, 5.7, 8]) barricades.push(road.at(distance, offset));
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

export function createFurniture(map) {
  const { bollards, barricades } = placeEdges(map);
  const stallMaterial = createStallMaterial();
  const group = new THREE.Group();
  group.add(
    createInstances(createBollard(), bollards),
    createInstances(createBarricade(), barricades),
    createStalls(map.layout.stalls, stallMaterial),
    createPaanStalls(map.paanStalls, stallMaterial),
    createBusShelters(map.layout.busStops),
    createRoadHoardings(map.road)
  );
  return group;
}

// The two posts and the metal sheet that hold up street signs at a height of `y`. signs.js only draws
// the front, so without the sheet the board could not be seen from behind.
function createPostsAt(y, signs) {
  const [{ width }] = signs;
  const posts = mergeColoured({ metal: 0x6d7276, sheet: 0x8b9094 }, [
    {
      metal: [-1, 1].map((side) =>
        pole([side, 0, -0.06], [side, y + POST_ABOVE_SIGN, -0.06], 0.04)
      ),
      sheet: [box(width, width / SIGN_ASPECT, 0.02, 0, y, -0.03)]
    }
  ]);
  return createInstances(
    posts,
    signs.map(({ x, z, yaw }) => ({ x, z, yaw }))
  );
}

// The posts and backs of street signs, which are all as wide but hang at different heights.
export function createSignPosts(signs) {
  const heights = [...new Set(signs.map(({ y }) => y))];
  const group = new THREE.Group();
  for (const y of heights) {
    group.add(
      createPostsAt(
        y,
        signs.filter((sign) => sign.y === y)
      )
    );
  }
  return group;
}
