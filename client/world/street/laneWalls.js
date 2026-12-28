import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { box, loft, mergeParts } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { createHoardingMaterial, createHoardingStrip } from './hoarding.js';
import { pole } from './pole.js';

const SEED = 1818;
const MIN_PIECE = 7;
const MAX_PIECE = 14;
const GATE_WIDTH = 3.4;
const GATE_CHANCE = 0.55;
const RAIL_POST_SPACING = 1.1;

// Every house has its own idea of a compound wall. `base` is the solid part.
const STYLES = [
  { material: 'cream', base: 1.45 },
  { material: 'stone', base: 1.15 },
  { material: 'ochre', base: 1.6 },
  { material: 'stone', base: 0.6, top: 'railing' },
  { material: 'whitewash', base: 1.35 },
  { material: 'stone', base: 0.45, top: 'sheets' },
  { material: 'brick', base: 1.3 }
];
// Both ends of a run are pale and high enough for the gutka stains in their corners to show.
const END_STYLES = STYLES.filter(({ material }) =>
  ['cream', 'whitewash'].includes(material)
);
const GATES = ['gateGreen', 'gateBrown', 'gateGrey'];

function measure(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(x - points[i - 1][0], z - points[i - 1][1]));
  }
  return lengths;
}

// The part of a line of points between two lengths along it.
function cut(points, lengths, from, to) {
  const pointAt = (length) => {
    const next = Math.max(
      1,
      lengths.findIndex((value) => value >= length)
    );
    const share = (length - lengths[next - 1]) / (lengths[next] - lengths[next - 1]);
    return [0, 1].map(
      (axis) =>
        points[next - 1][axis] + (points[next][axis] - points[next - 1][axis]) * share
    );
  };
  const inner = points.filter((_, i) => lengths[i] > from + 0.5 && lengths[i] < to - 0.5);
  // Lanes are nearly straight, so every fourth point is plenty.
  return [pointAt(from), ...inner.filter((_, i) => i % 4 === 3), pointAt(to)];
}

function createStrip(points, bottom, top) {
  return loft(
    points.map(([x, z]) => [
      [x, bottom, z],
      [x, top, z]
    ])
  );
}

function createCap(points, y) {
  return points.slice(1).map(([x, z], i) => {
    const [fromX, fromZ] = points[i];
    const length = Math.hypot(x - fromX, z - fromZ);
    return new THREE.BoxGeometry(0.3, 0.09, length + 0.05)
      .rotateY(Math.atan2(x - fromX, z - fromZ))
      .translate((x + fromX) / 2, y, (z + fromZ) / 2);
  });
}

function createRailing(points, bottom) {
  const parts = [];
  points.slice(1).forEach(([x, z], i) => {
    const [fromX, fromZ] = points[i];
    const count = Math.ceil(Math.hypot(x - fromX, z - fromZ) / RAIL_POST_SPACING);
    for (const height of [0.25, 0.85]) {
      parts.push(pole([fromX, bottom + height, fromZ], [x, bottom + height, z], 0.025));
    }
    for (let post = 0; post < count; post++) {
      const postX = fromX + ((x - fromX) * post) / count;
      const postZ = fromZ + ((z - fromZ) * post) / count;
      parts.push(pole([postX, bottom, postZ], [postX, bottom + 1, postZ], 0.022));
    }
  });
  return parts;
}

function createWallPiece(points, style) {
  const piece = {
    [style.material]: [createStrip(points, 0, style.base)],
    coping: createCap(points, style.base + 0.02)
  };
  if (style.top === 'railing') piece.iron = createRailing(points, style.base);
  return piece;
}

function createPillar([x, z], height) {
  return {
    pillar: [box(0.42, height, 0.42, x, height / 2, z)],
    coping: [box(0.54, 0.1, 0.54, x, height + 0.05, z)]
  };
}

function createGate(points, colour) {
  const [from, to] = [points[0], points.at(-1)];
  return {
    [colour]: [createStrip([from, to], 0.12, 1.65)],
    iron: [0.5, 1.15, 1.68].map((y) =>
      pole([from[0], y, from[1]], [to[0], y, to[1]], 0.03)
    )
  };
}

function buildRun(points, random, parts, sheets) {
  const lengths = measure(points);
  const total = lengths.at(-1);
  let from = 0;
  while (total - from > 0.5) {
    let to = from + MIN_PIECE + random() * (MAX_PIECE - MIN_PIECE);
    if (total - to < MIN_PIECE / 2) to = total;
    const isLast = to === total;
    const styles = from === 0 || isLast ? END_STYLES : STYLES;
    const style = styles[Math.floor(random() * styles.length)];
    const hasGate = to - from > GATE_WIDTH + 3 && random() < GATE_CHANCE && !isLast;
    const wallEnd = hasGate ? to - GATE_WIDTH : to;

    const wall = cut(points, lengths, from, wallEnd);
    parts.push(createWallPiece(wall, style), createPillar(wall[0], 1.85));
    if (style.top === 'sheets') sheets.push(createHoardingStrip(wall, style.base));
    if (hasGate) {
      const gate = cut(points, lengths, wallEnd, to);
      const colour = GATES[Math.floor(random() * GATES.length)];
      parts.push(createGate(gate, colour), createPillar(gate[0], 1.85));
    }
    from = to;
  }
  parts.push(createPillar(points.at(-1), 1.85));
}

// Drawn along the same points as the physics walls in streetColliders.js.
export function createLaneWalls(lanes) {
  const random = createRandom(SEED);
  const surface = (color) =>
    new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
  const plastered = (color) => chooseScan(surface(color), 'plaster');
  const materials = {
    cream: plastered(0xb9ab8e),
    ochre: plastered(0xa87f4c),
    whitewash: plastered(0xc3c4bd),
    brick: surface(0x87503c),
    stone: surface(0x57544f),
    coping: plastered(0x8b8579),
    pillar: plastered(0x9a907d),
    iron: surface(0x23292a),
    gateGreen: surface(0x2f5340),
    gateBrown: surface(0x5a3a28),
    gateGrey: surface(0x50565b)
  };
  const sheetMaterial = createHoardingMaterial();
  const group = new THREE.Group();
  for (const { edges } of lanes) {
    const parts = [];
    const sheets = [];
    edges.forEach((points) => buildRun(points, random, parts, sheets));
    group.add(mergeParts(materials, parts));
    for (const sheet of sheets) group.add(new THREE.Mesh(sheet, sheetMaterial));
  }
  return group;
}
