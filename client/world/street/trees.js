import * as THREE from 'three';
import { isNearLane } from '../../../shared/street/lanes.js';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { createRandom } from '../../../shared/random.js';
import { createDetailedInstances } from '../../detailedInstances.js';
import { createLeafMaterial } from './foliage.js';
import { createFeatherTexture } from './leafTextures.js';
import { placeLaneTrees } from './laneScenery.js';
import { TREE_KINDS } from './treeKinds.js';
import { createTreeModel } from './treeModel.js';

const CAMPUS_TREE_SEED = 1931;
// Trees stay out of the drive behind a campus gate, and those near the wall out of its arch.
const DRIVE_HALF_WIDTH = 4.5;
const GATE_ROOM = 10;
const CAMPUS_ROWS = [14, 23];
// Big old trees beside and over the drive of an arch gate, as [metres along, offset, scale, variant].
const DRIVE_TREES = [
  [-7.5, 19, 1, 0.1],
  [7, 21, 1.05, 0.35],
  [-5.5, 32, 1.1, 0.5],
  [6, 35, 1.1, 0.2],
  [0, 47, 1.2, 0.6]
];
// Tall trees throw their shadows a long way across the road.
const TREE_REACH = 21;
// Past this many metres trees have fewer, larger sprigs and plainer branches. That is
// well past where shadows are drawn, or those would change shape while driving.
const FAR_AWAY = 85;
// Street trees lean over the road, each a little differently, in radians.
const STREET_TURN = 1.1;
const STREET_TILT = 0.09;

// Whether a campus tree would stand in the drive or hide the gate.
function isInGateway(distance, gate, row) {
  const room = row === CAMPUS_ROWS[0] ? GATE_ROOM : DRIVE_HALF_WIDTH;
  return Math.abs(distance - gate) < room;
}

// The trees that fill the view through an arch gate.
function placeDriveTrees({ road, places }) {
  return places.campuses
    .filter(({ hasArch }) => hasArch)
    .flatMap(({ side, gate }) =>
      DRIVE_TREES.map(([along, offset, scale, variant], i) => {
        const { x, z } = road.at(gate + along, signedOffset(side, offset));
        return { x, z, yaw: i * 1.9, scale, variant };
      })
    );
}

function placeCampusTrees({ road, lanes, places }) {
  const random = createRandom(CAMPUS_TREE_SEED);
  const placements = [];
  for (const { side, from, to, gate, hasArch } of places.campuses) {
    for (let distance = from + 4; distance < to - 4; distance += 12 + random() * 6) {
      for (const row of CAMPUS_ROWS) {
        const offset = signedOffset(side, row + random() * 5);
        const { x, z } = road.at(distance, offset);
        if (isNearLane(lanes, x, z, 2)) continue;
        const tree = {
          x,
          z,
          yaw: random() * Math.PI * 2,
          scale: 0.75 + random() * 0.4,
          variant: random()
        };
        // Left out afterwards, so that all the other trees stay as they are.
        if (!hasArch || !isInGateway(distance, gate, row)) placements.push(tree);
      }
    }
  }
  return placements;
}

// Turns the crowns of the footpath trees over the road.
function placeStreetTrees(trees) {
  return trees.map(({ x, z, yaw, side, scale, variant }) => {
    // Reuses the variant's lower digits, so the turn does not depend on the kind of tree.
    const turn = ((variant * 100) % 1) - 0.5;
    return {
      x,
      z,
      yaw: yaw + (side === 'east' ? Math.PI : 0) + turn * STREET_TURN,
      pitch: (((variant * 1000) % 1) - 0.5) * STREET_TILT,
      scale,
      variant
    };
  });
}

// Shares the trees out between the kinds, never the same one twice in a row.
export function chooseKinds(placements) {
  const choices = TREE_KINDS.flatMap(({ share }, kind) => Array(share).fill(kind));
  let previous = null;
  return placements.map(({ variant }) => {
    let kind = choices[Math.floor(variant * choices.length)];
    if (kind === previous) kind = (kind + 1) % TREE_KINDS.length;
    previous = kind;
    return kind;
  });
}

// All the trees on the street, in the lanes and on the campuses. `leafTexture` is the picture of
// oval leaves that the hedges use too.
export function createTrees(map, leafTexture) {
  const { trees } = map.layout;
  // Those along the other roads come last, because the kind of a tree depends on the one before.
  const placements = [
    ...placeStreetTrees(trees.filter(({ routeId }) => !routeId)),
    ...placeCampusTrees(map),
    ...placeDriveTrees(map),
    ...placeLaneTrees(map.lanes, map.road, map.places.shops),
    ...placeStreetTrees(trees.filter(({ routeId }) => routeId))
  ];
  const kinds = chooseKinds(placements);
  const pictures = { leaf: leafTexture, feather: createFeatherTexture() };
  const group = new THREE.Group();
  TREE_KINDS.forEach((kind, i) => {
    const { picture, tint } = kind.leaves;
    const leafMaterial = createLeafMaterial(pictures[picture], tint, 1);
    const levels = [
      { model: createTreeModel(kind, leafMaterial, true), upTo: FAR_AWAY },
      { model: createTreeModel(kind, leafMaterial, false) }
    ];
    const chosen = placements.filter((_, index) => kinds[index] === i);
    group.add(createDetailedInstances(levels, chosen, { reach: TREE_REACH }));
  });
  return group;
}
