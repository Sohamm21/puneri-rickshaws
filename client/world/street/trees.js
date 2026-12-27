import * as THREE from 'three';
import { CAMPUSES } from '../../../shared/map/fcRoadPlaces.js';
import { isNearLane } from '../../../shared/map/lanes.js';
import { signedOffset } from '../../../shared/map/streetLayout.js';
import { createRandom } from '../../../shared/random.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { mergeColoured } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { createLeafCards, createLeafMaterial } from './foliage.js';
import { placeLaneTrees } from './laneScenery.js';
import { pole } from './pole.js';

const CAMPUS_TREE_SEED = 1931;
// Trees stay out of the drive behind a campus gate, and those near the wall out of its arch.
const DRIVE_HALF_WIDTH = 4.5;
const GATE_ROOM = 10;
const CAMPUS_ROWS = [14, 23];
// Big old trees beside and over the drive of an arch gate, as [metres along, offset, scale, variant].
const DRIVE_TREES = [
  [-7.5, 19, 1.7, 0.1],
  [7, 21, 1.8, 0.45],
  [-5.5, 32, 1.9, 0.5],
  [6, 35, 1.9, 0.2],
  [0, 47, 2, 0.4]
];
const TRUNK_HEIGHT = 3.2;
// Tall trees throw their shadows a long way across the road.
const TREE_REACH = 18;
// Past this many metres trees have fewer, larger sprigs and plainer branches.
const FAR_AWAY = 85;
const CANOPY_CENTRE = { x: 0, y: 6, z: 0 };
const TREE_KINDS = [
  { seed: 12, tint: 0xa8ac96, cardsPerClump: 6 },
  { seed: 40, tint: 0x8f9a80, cardsPerClump: 5 },
  // Thinner and yellower, showing its branches.
  { seed: 71, tint: 0xc2ae84, cardsPerClump: 3 }
];

function stepFrom([x, y, z], angle, outward, upward) {
  return [x + Math.cos(angle) * outward, y + upward, z + Math.sin(angle) * outward];
}

// One big limb that bends outwards and forks. Returns its branches and the leafy ends.
function growLimb(start, angle, random) {
  const elbow = stepFrom(start, angle, 1.3 + random() * 0.6, 1.4 + random() * 0.6);
  const fork = stepFrom(
    elbow,
    angle + (random() - 0.5) * 0.5,
    1.8 + random() * 0.9,
    1.1 + random() * 0.9
  );
  const ends = [-0.6, 0.6].map((spread) =>
    stepFrom(fork, angle + spread, 1.4 + random() * 0.8, 0.4 + random() * 0.8)
  );
  return {
    branches: [
      pole(start, elbow, 0.17, 0.11),
      pole(elbow, fork, 0.11, 0.06),
      ...ends.map((end) => pole(fork, end, 0.055, 0.02))
    ],
    clumps: [fork, ...ends]
  };
}

// An old spreading street tree with painted lower trunk. Its canopy arches over the road.
function createTree({ seed, tint, cardsPerClump }, leafTexture, isNear = true) {
  const random = createRandom(seed);
  const trunkTop = [0.25, TRUNK_HEIGHT, 0.1];
  const limbCount = 5;
  const limbs = Array.from({ length: limbCount }, (_, i) =>
    growLimb(trunkTop, ((i + random() * 0.5) / limbCount) * Math.PI * 2, random)
  );
  const clumps = [...limbs.flatMap((limb) => limb.clumps), [0, 7.6, 0], [0.8, 7, -0.8]];
  const cards = clumps.flatMap(([x, y, z]) =>
    Array.from({ length: cardsPerClump }, () => ({
      x: x + (random() - 0.5) * 2,
      y: y + (random() - 0.35) * 1.3,
      z: z + (random() - 0.5) * 2,
      size: 1.9 + random() * 0.9
    }))
  );

  const tree = mergeColoured({ bark: 0x5f5447, red: 0x8c3a30, white: 0xc9c3b6 }, [
    {
      bark: [
        pole([0, 0, 0], trunkTop, 0.34, 0.24),
        // The thin ends are lost among the leaves from far away.
        ...limbs.flatMap(({ branches }) => (isNear ? branches : branches.slice(0, 2)))
      ],
      red: [pole([0, 0, 0], [0.04, 0.55, 0.02], 0.37, 0.36)],
      white: [pole([0.04, 0.55, 0.02], [0.09, 1.1, 0.03], 0.36, 0.34)]
    }
  ]);
  tree.children.forEach(({ material }) => chooseScan(material, 'bark'));
  tree.add(
    new THREE.Mesh(
      createLeafCards(cards, CANOPY_CENTRE, random, isNear ? 1 : 2),
      createLeafMaterial(leafTexture, tint)
    )
  );
  return tree;
}

// Whether a campus tree would stand in the drive or hide the gate.
function isInGateway(distance, gate, row) {
  const room = row === CAMPUS_ROWS[0] ? GATE_ROOM : DRIVE_HALF_WIDTH;
  return Math.abs(distance - gate) < room;
}

// The trees that fill the view through an arch gate.
function placeDriveTrees(road) {
  return CAMPUSES.filter(({ hasArch }) => hasArch).flatMap(({ side, gate }) =>
    DRIVE_TREES.map(([along, offset, scale, variant], i) => {
      const { x, z } = road.at(gate + along, signedOffset(side, offset));
      return { x, z, yaw: i * 1.9, scale, variant };
    })
  );
}

function placeCampusTrees(road, lanes) {
  const random = createRandom(CAMPUS_TREE_SEED);
  const placements = [];
  for (const { side, from, to, gate, hasArch } of CAMPUSES) {
    for (let distance = from + 4; distance < to - 4; distance += 12 + random() * 6) {
      for (const row of CAMPUS_ROWS) {
        const offset = signedOffset(side, row + random() * 5);
        const { x, z } = road.at(distance, offset);
        if (isNearLane(lanes, x, z, 2)) continue;
        const tree = {
          x,
          z,
          yaw: random() * Math.PI * 2,
          scale: 1.1 + random() * 0.5,
          variant: random()
        };
        // Left out afterwards, so that all the other trees stay as they are.
        if (!hasArch || !isInGateway(distance, gate, row)) placements.push(tree);
      }
    }
  }
  return placements;
}

export function createTrees(road, trees, lanes, leafTexture) {
  const streetTrees = trees.map(({ x, z, size, variant }) => ({
    x,
    z,
    // Reuses the variant's lower digits, so the turn does not depend on the kind of tree.
    yaw: ((variant * 100) % 1) * Math.PI * 2,
    scale: 1 + size * 0.35,
    variant
  }));
  const placements = [
    ...streetTrees,
    ...placeCampusTrees(road, lanes),
    ...placeDriveTrees(road),
    ...placeLaneTrees(lanes, road)
  ];
  const group = new THREE.Group();
  TREE_KINDS.forEach((kind, i) => {
    const chosen = placements.filter(
      ({ variant }) => Math.floor(variant * TREE_KINDS.length) === i
    );
    const levels = [
      { model: createTree(kind, leafTexture), upTo: FAR_AWAY },
      { model: createTree(kind, leafTexture, false) }
    ];
    group.add(createDetailedInstances(levels, chosen, { reach: TREE_REACH }));
  });
  return group;
}
