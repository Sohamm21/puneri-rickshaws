import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { glowAtNight } from '../nightfall.js';
import {
  createCounterGoods,
  createLemonCharm,
  createSachetStrings,
  createShelf,
  createShelfGoods,
  createSpitDrum,
  createWetCloth
} from './paanGoods.js';
import { createBulb, createBulbGlows, lightFromBulb } from './stallBulb.js';
import { createCrate, createRod, createSheet } from './stallParts.js';
import { faceRoad } from './stalls.js';

// A box on four stacks of bricks, open towards the road, which is +x. It keeps within PAAN_STALL of
// shared/config.js, but for its roof, awning and counter.
const BODY = { front: 0.5, back: -0.58, halfLength: 0.74, bottom: 0.28, counter: 0.94 };
// `lip` is where it comes out between the walls and gets wider.
const COUNTER = { front: 0.62, lip: 0.53, back: 0.02, halfLength: 0.79, thick: 0.045 };
const ROOF = { front: 0.6, back: -0.76, halfLength: 0.9, middle: 2.3, slope: 0.12 };
const AWNING = { from: [0.56, 2.24], to: [1, 2.06], halfLength: 0.86, flap: 0.09 };
const BOARD = { front: 0.66, back: 0, bottom: 2.4, height: 0.37, halfLength: 0.77 };
const RAIL = { x: 0.6, y: 2.07, halfLength: 0.72 };
const SHELVES = { x: -0.46, heights: [1.12, 1.46, 1.8] };
const TINTS = { brick: 0xa5583a, prop: 0x5a5e60, edge: 0xd8a62c };
const DETAIL_DISTANCE = 32;
// What tells one stall from the next: the paint of its walls and posts, and its awning.
const LOOKS = [
  { walls: 0xffffff, post: 0x1f5a54, awning: 'stripedRoof', flap: 0xe8e0d2, seed: 77 },
  { walls: 0xffdf6e, post: 0x7a2a1a, awning: 'tarpaulin', flap: 0xd8e0ea, seed: 78 }
];
const SIGN_GLOW = { day: 0.12, night: 0.75 };

// How high the roof is, which leads the rain to the back.
const getRoofHeight = (x) => ROOF.middle + x * ROOF.slope;

// The walls, each with a painted outside and plain boards inside, so that they can be told apart.
function createWalls({ isNear }, { walls: tint }) {
  const { front, back, halfLength, bottom } = BODY;
  const wall = (picture, gap, side) =>
    createSheet(
      (across, up) => {
        const x = lerp(back, front, side > 0 ? across : 1 - across);
        return [x, lerp(bottom, getRoofHeight(x) - 0.02, up), side * (halfLength - gap)];
      },
      1,
      1,
      picture,
      tint
    );
  const rear = (gap) =>
    createSheet(
      (across, up) => [
        back + gap,
        lerp(bottom, getRoofHeight(back) - 0.02, up),
        lerp(-halfLength, halfLength, across)
      ],
      1,
      1,
      'paintedBoards',
      tint
    );
  const outside = [wall('paanSide', 0, 1), wall('paanSide', 0, -1), rear(0)];
  if (!isNear) return outside;
  return [
    ...outside,
    wall('paintedBoards', 0.03, 1),
    wall('paintedBoards', 0.03, -1),
    rear(0.03)
  ];
}

// The floor, the painted front below the counter, and the bricks that keep it all dry.
function createBase({ isNear }, { post }) {
  const { front, back, halfLength, bottom, counter } = BODY;
  const depth = front - back;
  const middle = (front + back) / 2;
  const base = [
    createCrate(
      [0.04, counter - bottom, halfLength * 2],
      { x: front, y: bottom, z: 0 },
      { side: 'paanFront', top: 'wood' }
    ),
    ...[
      [COUNTER.back, COUNTER.lip, halfLength - 0.03],
      [COUNTER.lip, COUNTER.front, COUNTER.halfLength]
    ].map(([from, to, reach]) =>
      createCrate(
        [to - from, COUNTER.thick, reach * 2],
        { x: (from + to) / 2, y: counter, z: 0 },
        { side: 'wood' }
      )
    )
  ];
  if (!isNear) return base;
  const bricks = [front - 0.1, back + 0.1].flatMap((x) =>
    [-1, 1].flatMap((side) =>
      [0, 1, 2].map((layer) =>
        createCrate(
          [0.2, 0.085, 0.24],
          { x, y: layer * 0.09, z: side * (halfLength - 0.13), yaw: (layer % 2) * 0.12 },
          { side: 'wood', tint: TINTS.brick }
        )
      )
    )
  );
  const slab = { x: middle, y: bottom - 0.03, z: 0 };
  const posts = [front + 0.005, back].flatMap((x) =>
    [-halfLength, halfLength].map((z) =>
      createCrate(
        [0.055, getRoofHeight(x) - bottom - 0.02, 0.055],
        { x, y: bottom, z },
        { side: 'white', tint: post }
      )
    )
  );
  const strips = [bottom, counter - 0.05].map((y) =>
    createCrate(
      [0.06, 0.05, halfLength * 2],
      { x: front + 0.005, y, z: 0 },
      { side: 'white', tint: post }
    )
  );
  return [
    ...base,
    ...bricks,
    createCrate([depth, 0.05, halfLength * 2], slab, { side: 'wood' }),
    ...posts,
    ...strips
  ];
}

// A corrugated roof, and a striped awning on two props above whoever is waiting.
function createRoof({ isNear }, { awning, flap: flapTint }) {
  const { front, back, halfLength } = ROOF;
  const ridges = isNear ? 48 : 1;
  const ridge = (share) => (isNear && Math.round(share * ridges) % 2 ? 0.012 : 0);
  const sheet = createSheet(
    (across, up) => {
      const x = lerp(back, front, up);
      return [x, getRoofHeight(x) + ridge(across), lerp(halfLength, -halfLength, across)];
    },
    ridges,
    1,
    'rustyTin'
  );
  const [[fromX, fromY], [toX, toY]] = [AWNING.from, AWNING.to];
  const alongAwning = (across) => lerp(AWNING.halfLength, -AWNING.halfLength, across);
  const cloth = createSheet(
    (across, up) => {
      const sag = isNear ? 0.03 * Math.sin(up * Math.PI) : 0;
      return [lerp(toX, fromX, up), lerp(toY, fromY, up) - sag, alongAwning(across)];
    },
    1,
    isNear ? 3 : 1,
    awning
  );
  const flap = createSheet(
    (across, up) => {
      // It ends in small waves, one for each stripe.
      const wave = isNear ? 0.03 * Math.abs(Math.sin(across * Math.PI * 8)) : 0;
      return [
        toX + (1 - up) * 0.012,
        toY - (1 - up) * (AWNING.flap + wave),
        alongAwning(across)
      ];
    },
    isNear ? 32 : 1,
    1,
    awning,
    flapTint
  );
  if (!isNear) return [sheet, cloth, flap];
  const props = [-1, 1].map((side) =>
    createRod(
      [BODY.front + 0.03, 1.62, side * BODY.halfLength],
      [toX - 0.02, toY - 0.01, side * (AWNING.halfLength - 0.03)],
      0.011,
      TINTS.prop
    )
  );
  const bar = createRod(
    [toX, toY, -AWNING.halfLength],
    [toX, toY, AWNING.halfLength],
    0.011,
    TINTS.prop
  );
  return [sheet, cloth, flap, ...props, bar];
}

// The board on the roof, painted at the front and on both ends, where drivers coming up the road see it.
function createBoard() {
  const { front, back, bottom, height, halfLength } = BOARD;
  const top = bottom + height;
  const end = (side) =>
    createSheet(
      (across, up) => [
        lerp(back, front, side > 0 ? across : 1 - across),
        lerp(bottom, top, up),
        side * halfLength
      ],
      1,
      1,
      'paanShort'
    );
  const long = createSheet(
    (across, up) => [front, lerp(bottom, top, up), lerp(halfLength, -halfLength, across)],
    1,
    1,
    'paanSign'
  );
  return [long, end(1), end(-1)];
}

// The frame of that board, and the sheet behind it.
function createBoardFrame() {
  const { front, back, bottom, height, halfLength } = BOARD;
  const top = bottom + height;
  const edge = (y) => [
    createRod([front, y, -halfLength], [front, y, halfLength], 0.018, TINTS.edge),
    ...[-1, 1].map((side) =>
      createRod(
        [back, y, side * halfLength],
        [front, y, side * halfLength],
        0.018,
        TINTS.edge
      )
    )
  ];
  const legs = [back, front].flatMap((x) =>
    [-1, 1].map((side) =>
      createRod(
        [x, getRoofHeight(x), side * halfLength],
        [x, top, side * halfLength],
        0.018,
        TINTS.prop
      )
    )
  );
  const cover = createSheet(
    (across, up) => [
      lerp(back, front, up),
      top - 0.005,
      lerp(halfLength, -halfLength, across)
    ],
    1,
    1,
    'rustyTin'
  );
  return [...edge(bottom), ...edge(top), ...legs, cover];
}

// One paan stall as three meshes: what is dull, what shines and what is lit at night.
function createPaanStall(look, detail, materials) {
  const { isNear } = detail;
  const random = createRandom(look.seed);
  const goodsY = BODY.counter + COUNTER.thick;
  const dull = [
    ...createWalls(detail, look),
    ...createBase(detail, look),
    ...createRoof(detail, look),
    createWetCloth(goodsY, COUNTER.front)
  ];
  const shiny = createSachetStrings(RAIL, detail, random);
  if (isNear) {
    const { x, heights } = SHELVES;
    dull.push(
      ...createBoardFrame(),
      ...heights.map((y) => createShelf(x, y)),
      ...createBulb([BODY.back + 0.04, 2.14, 0.6]),
      ...createSpitDrum([0.32, 0, -BODY.halfLength - 0.24]),
      createRod(
        [RAIL.x, RAIL.y, -RAIL.halfLength],
        [RAIL.x, RAIL.y, RAIL.halfLength],
        0.009,
        TINTS.prop
      )
    );
    shiny.push(
      ...createCounterGoods(goodsY, random),
      ...heights.flatMap((y, i) => createShelfGoods(x, y + 0.025, i, random)),
      ...createLemonCharm([AWNING.to[0] - 0.02, AWNING.to[1] - 0.02, 0.3])
    );
  }
  const group = new THREE.Group();
  for (const [name, parts] of Object.entries({ dull, shiny, lit: createBoard() }))
    group.add(new THREE.Mesh(mergeGeometries(parts), materials[name]));
  return group;
}

// The materials of a paan stall, which all use the picture of `stallMaterial`.
function createMaterials(stallMaterial) {
  const { map } = stallMaterial;
  const shiny = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.3,
    metalness: 0.25
  });
  const lit = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.55,
    emissive: 0xffffff,
    emissiveMap: map
  });
  return {
    dull: stallMaterial,
    shiny: lightFromBulb(shiny),
    lit: glowAtNight(lit, SIGN_GLOW.night, SIGN_GLOW.day)
  };
}

// The paan stalls of the map at `places`, where autos fill up their gutka. `stallMaterial` is the one of
// stalls.js.
export function createPaanStalls(places, stallMaterial) {
  const group = new THREE.Group();
  if (places.length === 0) return group;
  const placements = faceRoad(places);
  const materials = createMaterials(stallMaterial);
  LOOKS.forEach((look, number) => {
    const alike = placements.filter((_, i) => i % LOOKS.length === number);
    if (alike.length === 0) return;
    const near = createPaanStall(look, { isNear: true }, materials);
    const far = createPaanStall(look, { isNear: false }, materials);
    group.add(
      createDetailedInstances(
        [{ model: near, upTo: DETAIL_DISTANCE }, { model: far }],
        alike
      )
    );
  });
  return group.add(createBulbGlows(placements));
}
