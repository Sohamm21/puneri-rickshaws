import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREE_TRUNK_RADIUS } from '../../../shared/street/streetLayout.js';
import { createRandom } from '../../../shared/random.js';
import { mergeColoured } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { branch } from './branch.js';
import { createLeafCards } from './foliage.js';
import { WOOD_COLOUR } from './leafTextures.js';
import { growTree } from './treeGrowth.js';

const WOOD_COLOURS = { bark: 0x40362d, red: 0x8c3a30, white: 0xc9c3b6 };
// Paint on the trunk ends at these heights.
const RED_TOP = 0.55;
const WHITE_TOP = 1.1;
// The foot of the trunk as [height, thickness, how ridged it is]. Roots spread out at the ground.
const FOOT = [
  [0, 1.55, 0.2],
  [0.2, 1.22, 0.14],
  [RED_TOP, 1.06, 0.08],
  [WHITE_TOP, 1, 0.05]
];
// Hanging roots end above the tallest bus.
const LOWEST_ROOT = 3.9;

function createTrunk(trunkAt, height, sides) {
  const rows = [
    ...FOOT,
    [height * 0.62, 0.92, 0.05],
    [height, 0.8, 0],
    // Closes the top between the limbs.
    [height + 0.35, 0.2, 0]
  ];
  const section = (from, to) => {
    const part = rows.slice(from, to + 1);
    return branch(
      part.map(([y]) => trunkAt(y)),
      part.map(([, thickness]) => thickness * TREE_TRUNK_RADIUS),
      sides,
      part.map(([, , ridges]) => ridges)
    );
  };
  return {
    red: [section(0, 2)],
    white: [section(2, 3)],
    bark: [section(3, rows.length - 1)]
  };
}

// Thin roots that hang down from the limbs of a banyan.
function createHangingRoots(limbs, count, random) {
  return Array.from({ length: count }, (_, i) => {
    const [, elbow, end] = limbs[i % limbs.length].points;
    const share = random() * 0.6;
    const [x, y, z] = elbow.map((value, axis) => value + (end[axis] - value) * share);
    const bottom = Math.max(LOWEST_ROOT, y - 1 - random() * 2.2);
    return branch(
      [
        [x, y, z],
        [x + (random() - 0.5) * 0.3, bottom, z]
      ],
      [0.03, 0.012],
      3
    );
  });
}

function createWood(kind, { trunkAt, limbs, twigs }, random, isNear) {
  const toBranch = (sides) => (part) => branch(part.points, part.radii, sides);
  const parts = [
    createTrunk(trunkAt, kind.trunk.height, isNear ? 8 : 4),
    { bark: limbs.map(toBranch(isNear ? 5 : 3)) }
  ];
  // Thin branches are lost among the leaves from far away.
  if (isNear) {
    parts.push({
      bark: [
        ...twigs.map(toBranch(3)),
        ...createHangingRoots(limbs, kind.hangingRoots ?? 0, random)
      ]
    });
  }
  return mergeColoured(WOOD_COLOURS, parts).children[0];
}

function placeCards(clumps, { spread }, { perClump, size }, random) {
  return clumps.flatMap(([x, y, z]) =>
    Array.from({ length: perClump }, () => ({
      x: x + (random() - 0.5) * 2 * spread,
      y: y + (random() - 0.3) * 0.9,
      z: z + (random() - 0.5) * 2 * spread,
      size: size * (0.8 + random() * 0.4)
    }))
  );
}

// Wood that can be drawn with the material of the leaves, using the plain middle of their picture.
function toLeafLayout(geometry, tint) {
  const base = new THREE.Color(WOOD_COLOUR).multiply(new THREE.Color(tint));
  const { position, color } = geometry.attributes;
  for (let i = 0; i < color.count; i++) {
    color.setXYZ(
      i,
      color.getX(i) / base.r,
      color.getY(i) / base.g,
      color.getZ(i) / base.b
    );
  }
  const middle = new Float32Array(position.count * 2).fill(0.5);
  return geometry.setAttribute('uv', new THREE.BufferAttribute(middle, 2));
}

// One old street tree with a painted foot, which leans and spreads towards +x. The one for far
// away is a single mesh with fewer, larger cards.
export function createTreeModel(kind, leafMaterial, isNear) {
  const random = createRandom(kind.seed);
  const { crown, leaves } = kind;
  const grown = growTree(kind, random);
  const cards = placeCards(grown.clumps, crown, leaves, random);
  const centre = { x: (crown.road - crown.wall) / 2, y: crown.edge - 1.5, z: 0 };
  const leafCards = createLeafCards(cards, centre, random, isNear ? 1 : 2);
  const wood = createWood(kind, grown, random, isNear);
  if (!isNear) {
    const whole = mergeGeometries([toLeafLayout(wood.geometry, leaves.tint), leafCards]);
    return new THREE.Group().add(new THREE.Mesh(whole, leafMaterial));
  }
  chooseScan(wood.material, 'bark');
  return new THREE.Group().add(wood, new THREE.Mesh(leafCards, leafMaterial));
}
