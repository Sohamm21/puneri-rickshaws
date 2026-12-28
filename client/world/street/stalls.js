import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STREET } from '../../../shared/config.js';
import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { lightFromDoor } from '../nightfall.js';
import { createCrate, createRod, createSheet, paint } from './stallParts.js';
import { createStallTexture } from './stallPictures.js';
import { RAIL, STOCK, TABLE } from './stallStock.js';
import { createVariants } from './variants.js';

// Everything keeps within the size that lampCasters.js and streetColliders.js know. +x faces the
// road, and z runs along the footpath.
const CANOPY = {
  y: 2.33,
  halfWidth: 0.9,
  halfLength: 1.28,
  slope: 0.14,
  sag: 0.13,
  flap: 0.2
};
const UMBRELLA = { top: 2.46, edge: 2.06, halfWidth: 0.92, halfLength: 1.24, corners: 8 };
const UMBRELLA_TINTS = [0xc4302a, 0xe8dcc0];
const POST = { x: 0.6, z: 1.05 };
const STOOL = { x: -0.62, z: 0.64, y: 0.42, size: 0.3, colour: 0x2a68b0 };
const DETAIL = {
  near: { cloth: 18, clothEnd: 6, roof: [8, 6], flap: 10, garment: [4, 2], isNear: true },
  far: { cloth: 1, clothEnd: 1, roof: [2, 2], flap: 1, garment: [1, 1], isNear: false }
};
const DETAIL_DISTANCE = 30;
// How strongly the bulb lights the goods in the evening. It is no real lamp.
const BULB_LIGHT = 0.55;
const BULB_TINT = [2.6, 2.3, 1.6];
const BAMBOO = 0xe0b87c;
const ROPE = 0xcab893;
const DARK_METAL = 0x4a4d50;

// Each kind of stall: what it sells, which cloth is on the table and what keeps the sun off.
const KINDS = [
  {
    sells: 'clothes',
    cloth: 'clothChecks',
    roof: 'tarpaulin',
    price: 'priceFixed',
    seed: 11
  },
  {
    sells: 'jewellery',
    cloth: 'clothPlain',
    roof: 'umbrella',
    price: 'priceAny',
    seed: 12
  },
  {
    sells: 'shades',
    cloth: 'clothStripes',
    roof: 'patchedRoof',
    price: 'priceAny',
    seed: 13
  },
  {
    sells: 'books',
    cloth: 'clothFlowers',
    roof: 'stripedRoof',
    price: 'priceAny',
    seed: 14
  },
  {
    sells: 'bags',
    cloth: 'clothPlain',
    roof: 'patchedRoof',
    price: 'priceFixed',
    seed: 15
  },
  {
    sells: 'clothes',
    cloth: 'clothFlowers',
    roof: 'stripedRoof',
    price: 'priceFixed',
    seed: 16
  },
  {
    sells: 'shades',
    cloth: 'clothChecks',
    roof: 'tarpaulin',
    price: 'priceAny',
    seed: 17
  }
];
// How far apart in this list two stalls next to each other are.
const KIND_STEP = 3;

// The table with the cloth that hangs over its front and both ends. The back is open, so its legs
// can be seen from behind. `goods` is the picture of what lies flat on it.
function createTable({ cloth }, goods, { cloth: columns, clothEnd, isNear }, random) {
  const { top, front, back, halfLength, hem } = TABLE;
  const phase = random() * 6;
  const loose = isNear ? 0.035 : 0;
  // It hangs in waves that are deepest at the hem, and not equally low everywhere.
  const wave = (along, up) => Math.sin(along * 21 + phase) * loose * (1 - up);
  const heightAt = (along, up) =>
    lerp(hem + loose * Math.sin(along * 3.1 + phase), top, up);
  const across = (from, to) => (share) => lerp(from, to, share);
  const alongTable = across(halfLength, -halfLength);
  const parts = [
    createSheet((x, up) => [lerp(front, back, up), top, alongTable(x)], 1, 1, goods),
    createSheet(
      (share, up) => {
        const z = alongTable(share);
        return [front + 0.03 * (1 - up) + wave(z, up), heightAt(z, up), z];
      },
      columns,
      1,
      cloth
    ),
    ...[-1, 1].map((end) =>
      createSheet(
        (share, up) => {
          const x = lerp(back, front, end < 0 ? 1 - share : share);
          return [x, heightAt(x, up), end * (halfLength + 0.03 * (1 - up)) + wave(x, up)];
        },
        clothEnd,
        1,
        cloth
      )
    )
  ];
  if (!isNear) return parts;
  const legs = [back + 0.05, front - 0.08].flatMap((x) =>
    [-0.92, 0.92].map((z) =>
      createRod([x, 0, z], [x, top - 0.01, z], 0.024, 0xffffff, 'wood')
    )
  );
  return [...parts, ...legs];
}

// Boxes and a sack with more goods under the table, and a stool for whoever sells them.
function createStorage() {
  const { x, y, z, size, colour } = STOOL;
  const legs = [-1, 1].flatMap((right) =>
    [-1, 1].map((ahead) => {
      const foot = [x + right * size * 0.42, 0, z + ahead * size * 0.42];
      return createRod(foot, [foot[0], y, foot[2]], 0.02, colour);
    })
  );
  const cardboard = { side: 'cardboard' };
  const sack = new THREE.SphereGeometry(0.21, 7, 4).scale(1, 1.15, 1.1);
  return [
    createCrate([0.42, 0.3, 0.5], { x: 0.24, y: 0, z: -0.5, yaw: 0.12 }, cardboard),
    createCrate([0.36, 0.36, 0.42], { x: -0.1, y: 0, z: 0.05, yaw: -0.2 }, cardboard),
    createCrate([size, 0.04, size], { x, y, z }, { side: 'white', tint: colour }),
    paint(sack.translate(0.22, 0.2, 0.52), 'sackcloth'),
    ...legs
  ];
}

// How high the cloth roof is, which sags between the poles.
function getRoofHeight(x, z) {
  const { y, halfWidth, halfLength, slope, sag } = CANOPY;
  const middle = (1 - (x / halfWidth) ** 2) * (1 - (z / halfLength) ** 2);
  return y + x * slope - sag * middle;
}

// One pole of bamboo that does not stand quite upright, with the rope to its corner of the sheet.
function createPost(x, z, isNear, random) {
  const lean = () => (random() - 0.5) * 0.1;
  const top = getRoofHeight(x, z);
  const post = createRod([x + lean(), 0, z + lean()], [x, top, z], 0.026, BAMBOO, 'wood');
  if (!isNear) return [post];
  const cornerX = Math.sign(x) * CANOPY.halfWidth;
  const cornerZ = Math.sign(z) * CANOPY.halfLength;
  const knot = [x, top - 0.16, z];
  return [
    post,
    createRod(knot, [cornerX, getRoofHeight(cornerX, cornerZ), cornerZ], 0.007, ROPE),
    createRod(knot, [x, top - 0.09, z], 0.034, ROPE)
  ];
}

// A sheet tied over four poles, with a loose flap along the front.
function createCanopy(
  { roof },
  { roof: [columns, rows], flap: flapColumns, isNear },
  random
) {
  const { halfWidth, halfLength, flap } = CANOPY;
  const phase = random() * 6;
  const alongRoof = (share) => lerp(halfLength, -halfLength, share);
  // The free edge is drawn in between the ropes.
  const pull = (z) =>
    isNear ? 0.05 * Math.sin((z / halfLength) * Math.PI * 1.5 + phase) : 0;
  return [
    createSheet(
      (share, up) => {
        const [x, z] = [lerp(-halfWidth, halfWidth, up), alongRoof(share)];
        return [x, getRoofHeight(x, z), z];
      },
      columns,
      rows,
      roof
    ),
    createSheet(
      (share, up) => {
        const z = alongRoof(share);
        const low = (1 - up) * (flap + pull(z));
        return [halfWidth + (1 - up) * 0.03, getRoofHeight(halfWidth, z) - low, z];
      },
      flapColumns,
      1,
      roof,
      0xe2dccf
    ),
    ...[-POST.x, POST.x].flatMap((x) =>
      [-POST.z, POST.z].flatMap((z) => createPost(x, z, isNear, random))
    )
  ];
}

// A big old umbrella on a pole, with panels in two colours and a short valance.
function createUmbrella({ isNear }) {
  const { top, edge, halfWidth, halfLength, corners } = UMBRELLA;
  const rim = (i) => {
    const angle = ((i + 0.5) / corners) * Math.PI * 2;
    return [Math.cos(angle) * halfWidth, Math.sin(angle) * halfLength];
  };
  const panels = Array.from({ length: corners }, (_, i) => {
    const tint = UMBRELLA_TINTS[i % UMBRELLA_TINTS.length];
    const [from, to] = [rim(i), rim(i + 1)];
    const edgeAt = (share) => [0, 1].map((axis) => lerp(from[axis], to[axis], share));
    // The cloth hangs in between the ribs.
    const slack = (up) => (isNear ? 0.05 * Math.sin(up * Math.PI) : 0);
    const panel = createSheet(
      (share, up) => {
        const [x, z] = edgeAt(share);
        return [x * (1 - up), lerp(edge, top, up) - slack(up), z * (1 - up)];
      },
      1,
      isNear ? 3 : 1,
      'umbrella',
      tint
    );
    const valance = createSheet(
      (share, up) => {
        const [x, z] = edgeAt(share);
        return [x, edge - (1 - up) * (share === 0.5 ? 0.16 : 0.09), z];
      },
      isNear ? 2 : 1,
      1,
      'umbrella',
      tint
    );
    return [panel, valance];
  });
  return [createRod([-0.05, 0, 0], [0, top, 0], 0.024, DARK_METAL), ...panels.flat()];
}

// The price on a piece of a box, and the bulb on a wire under the roof.
function createSmallThings({ price }, { isNear }) {
  const tag = createSheet(
    (across, up) => [
      0.63 - 0.02 * up,
      0.4 + 0.27 * up + (across - 0.5) * 0.03,
      0.72 - across * 0.36
    ],
    1,
    1,
    price
  );
  if (!isNear) return [tag];
  const bulb = paint(new THREE.SphereGeometry(0.04, 6, 5), 'white');
  const { color } = bulb.attributes;
  for (let i = 0; i < color.count; i++) color.setXYZ(i, ...BULB_TINT);
  return [
    tag,
    createRod([0.3, 2.25, 0.1], [0.3, 1.86, 0.1], 0.005, 0x1d1d1f),
    bulb.translate(0.3, 1.83, 0.1)
  ];
}

// One stall in one mesh.
function createStall(kind, detailName, material) {
  const detail = DETAIL[detailName];
  const random = createRandom(kind.seed);
  const stock = STOCK[kind.sells];
  const { x, y, halfLength } = RAIL;
  const parts = [
    ...createTable(kind, stock.table, detail, random),
    ...stock.create(detail, random),
    ...(kind.roof === 'umbrella'
      ? createUmbrella(detail)
      : createCanopy(kind, detail, random)),
    ...createSmallThings(kind, detail),
    ...(stock.hasRail
      ? [createRod([x, y, -halfLength], [x, y, halfLength], 0.014, BAMBOO, 'wood')]
      : []),
    ...(detail.isNear ? createStorage() : [])
  ];
  return new THREE.Group().add(new THREE.Mesh(mergeGeometries(parts), material));
}

function createMaterial() {
  const material = new THREE.MeshStandardMaterial({
    map: createStallTexture(),
    vertexColors: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.92
  });
  return lightFromDoor(material, BULB_LIGHT);
}

// Stalls along the footpath, all facing the road. Each sells something else than the next one.
export function createStalls(stalls) {
  const placements = stalls.map((stall, i) => ({
    ...stall,
    variant: (((i * KIND_STEP) % KINDS.length) + 0.5) / KINDS.length,
    y: STREET.footpathHeight,
    yaw: stall.side === 'east' ? stall.yaw + Math.PI : stall.yaw
  }));
  const material = createMaterial();
  return new THREE.Group().add(
    ...createVariants(KINDS, placements, (kind, sameKind) =>
      createDetailedInstances(
        [
          { model: createStall(kind, 'near', material), upTo: DETAIL_DISTANCE },
          { model: createStall(kind, 'far', material) }
        ],
        sameKind
      )
    )
  );
}
