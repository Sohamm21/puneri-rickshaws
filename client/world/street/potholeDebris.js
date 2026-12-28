import * as THREE from 'three';
import { getEdgeDistance } from '../../../shared/street/potholeShape.js';
import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { box } from '../../geometry.js';
import { branch } from './branch.js';

export const DEBRIS_COLOURS = {
  tar: 0x2c2a28,
  stone: 0x6f695f,
  brick: 0x8a4a35,
  wood: 0x54432f,
  leaf: 0x4c5a2c
};
const PIECES = 9;
const MOST_TRIES = 80;
// Metres from the broken edge where pieces lie: inside, and outside of it.
const NEAR_EDGE = { inside: 0.25, outside: 0.5 };
const WARNINGS = [createBricks, createBranch, createStones];
// Metres between holes that somebody has marked.
const WARNING_GAP = 180;

// An angular lump with eight sides, resting on the ground.
function createLump(width, height, random) {
  const jitter = () => lerp(0.6, 1, random());
  const [top, bottom] = [
    [0, height, 0],
    [0, -height * 0.4, 0]
  ];
  const ring = Array.from({ length: 4 }, (_, i) => {
    const angle = ((i + random() * 0.6) / 4) * Math.PI * 2;
    const reach = width * jitter();
    return [Math.cos(angle) * reach, height * 0.5 * random(), Math.sin(angle) * reach];
  });
  const corners = ring.flatMap((corner, i) => {
    const next = ring[(i + 1) % 4];
    return [next, corner, top, corner, next, bottom];
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Broken tar and stones, more of them ahead of the hole, where wheels have thrown them.
function createPieces({ form }, random, place) {
  const parts = { tar: [], stone: [] };
  for (let i = 0; i < MOST_TRIES; i++) {
    if (parts.tar.length + parts.stone.length === PIECES) break;
    const right = lerp(-1.7, 1.7, random());
    const back = lerp(-1.7, 1.3, random());
    const edge = getEdgeDistance(form, right, back);
    if (edge > NEAR_EDGE.inside || edge < -NEAR_EDGE.outside * random()) continue;
    const isTar = random() < 0.5;
    const width = isTar ? lerp(0.035, 0.1, random() ** 2) : lerp(0.02, 0.055, random());
    const height = isTar ? lerp(0.012, 0.025, random()) : width * 0.8;
    parts[isTar ? 'tar' : 'stone'].push(
      place(createLump(width, height, random), right, back)
    );
  }
  return parts;
}

// The warnings that people put into a deep hole.
function createBricks(random, place) {
  return {
    brick: [
      place(box(0.23, 0.075, 0.11, 0, 0.037, 0).rotateY(0.4), -0.12, 0.05),
      place(box(0.23, 0.075, 0.11, 0, 0.037, 0).rotateY(1.7), 0.14, -0.04),
      place(box(0.11, 0.23, 0.075, 0, 0.115, 0).rotateY(0.9), 0, 0.1)
    ]
  };
}

function createStones(random, place) {
  return {
    stone: [
      place(createLump(0.17, 0.2, random), -0.15, 0),
      place(createLump(0.14, 0.16, random), 0.16, 0.08),
      place(createLump(0.12, 0.13, random), 0.04, -0.17)
    ]
  };
}

function createBranch(random, place) {
  const stem = [
    [0, 0, 0],
    [0.05, 0.4, 0.03],
    [0.16, 0.85, 0.02]
  ];
  const twig = [
    [0.05, 0.4, 0.03],
    [-0.16, 0.72, 0.1]
  ];
  const leaves = Array.from({ length: 16 }, () => {
    const height = lerp(0.5, 0.95, random());
    return new THREE.CircleGeometry(lerp(0.05, 0.08, random()), 4)
      .scale(0.6, 1.3, 1)
      .rotateX(lerp(-1.2, 1.2, random()))
      .rotateY(random() * Math.PI * 2)
      .translate(lerp(-0.2, 0.28, random()), height, lerp(-0.14, 0.18, random()));
  });
  return {
    wood: [branch(stem, [0.016, 0.012, 0.006], 5), branch(twig, [0.009, 0.004], 4)].map(
      (geometry) => place(geometry, 0, 0)
    ),
    leaf: leaves.map((geometry) => place(geometry, 0, 0))
  };
}

// Picks the few deepest holes that are far from each other, one for each kind of warning.
export function chooseMarkedHoles(potholes) {
  const marked = [];
  for (const pothole of [...potholes].sort((a, b) => b.depth - a.depth)) {
    if (marked.length === WARNINGS.length) break;
    const isAlone = marked.every(
      ({ distance }) => Math.abs(distance - pothole.distance) > WARNING_GAP
    );
    if (isAlone) marked.push(pothole);
  }
  return marked;
}

// Everything loose around one hole, as parts for `mergeColoured`. `heightAt` says how high the
// ground is at x, z, in the hole as well. `marked` is the list from `chooseMarkedHoles`.
export function createDebris(pothole, marked, heightAt) {
  const random = createRandom(Math.floor(pothole.shape * 1e6) + 2);
  const { x, z, yaw } = pothole;
  // Moves something to a place to the right of and behind the middle of the hole.
  const place = (geometry, right, back) => {
    const atX = x + right * Math.cos(yaw) + back * Math.sin(yaw);
    const atZ = z - right * Math.sin(yaw) + back * Math.cos(yaw);
    return geometry.rotateY(yaw).translate(atX, heightAt(atX, atZ), atZ);
  };
  const parts = [createPieces(pothole, random, place)];
  const createWarning = WARNINGS[marked.indexOf(pothole)];
  if (createWarning) parts.push(createWarning(random, place));
  return parts;
}
