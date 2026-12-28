import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { box, loft, mergeParts } from '../../geometry.js';
import { chooseScan } from '../scans.js';
import { createHoardingMaterial, createHoardingStrip } from './hoarding.js';
import { pole } from './pole.js';
import { markWall, WALL_KINDS, wearWalls } from './wallWear.js';

const SEED = 1818;
const MIN_PIECE = 7;
const MAX_PIECE = 14;
const GATE_WIDTH = 3.4;
const GATE_CHANCE = 0.55;
const RAIL_POST_SPACING = 1.1;
// Pillars that hold up a long wall, and stand a little over its coping.
const PILLAR = { spacing: 3.2, width: 0.3, above: 0.16 };

// Every house has its own idea of a compound wall. `base` is the solid part.
export const WALL_STYLES = [
  { material: 'cream', base: 1.45 },
  { material: 'stone', base: 1.15 },
  { material: 'ochre', base: 1.6 },
  { material: 'stone', base: 0.6, top: 'railing' },
  { material: 'whitewash', base: 1.35 },
  { material: 'stone', base: 0.45, top: 'sheets' },
  { material: 'brick', base: 1.3 }
];
// Both ends of a run are pale and high enough for the gutka stains in their corners to show.
const END_STYLES = WALL_STYLES.filter(({ material }) =>
  ['cream', 'whitewash'].includes(material)
);
const GATES = ['gateGreen', 'gateBrown', 'gateGrey'];
export const WALL_COLOURS = {
  cream: 0xb9ab8e,
  ochre: 0xa87f4c,
  whitewash: 0xc3c4bd,
  brick: 0x87503c,
  stone: 0x57544f,
  coping: 0x8b8579,
  pillar: 0x9a907d,
  iron: 0x23292a,
  gateGreen: 0x2f5340,
  gateBrown: 0x5a3a28,
  gateGrey: 0x50565b
};
const PLASTERED = ['cream', 'ochre', 'whitewash', 'coping', 'pillar'];
const KINDS = {
  cream: WALL_KINDS.compound,
  ochre: WALL_KINDS.compound,
  whitewash: WALL_KINDS.compound,
  brick: WALL_KINDS.brick,
  stone: WALL_KINDS.stone,
  coping: WALL_KINDS.painted,
  pillar: WALL_KINDS.painted
};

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
    return new THREE.BoxGeometry(0.22, 0.09, length + 0.05)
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

// The pillars between both ends of a piece of wall, turned along it.
function createPillars(points, base) {
  const lengths = measure(points);
  const total = lengths.at(-1);
  const count = Math.round(total / PILLAR.spacing);
  const { width, above } = PILLAR;
  const height = base + above;
  return Array.from({ length: Math.max(0, count - 1) }, (_, i) => {
    const along = ((i + 1) * total) / count;
    const next = Math.max(
      1,
      lengths.findIndex((length) => length >= along)
    );
    const [[fromX, fromZ], [x, z]] = [points[next - 1], points[next]];
    const share = (along - lengths[next - 1]) / (lengths[next] - lengths[next - 1]);
    return box(width, height, width, 0, height / 2, 0)
      .rotateY(Math.atan2(x - fromX, z - fromZ))
      .translate(fromX + (x - fromX) * share, 0, fromZ + (z - fromZ) * share);
  });
}

function createWallPiece(points, style) {
  const piece = {
    [style.material]: [createStrip(points, 0, style.base)],
    coping: createCap(points, style.base + 0.02),
    pillar: createPillars(points, style.base)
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

// Tells the shader of the walls what each part is made of. Returns the part.
function markPart(part) {
  for (const [name, geometries] of Object.entries(part)) {
    for (const geometry of geometries) markWall(geometry, KINDS[name] ?? WALL_KINDS.none);
  }
  return part;
}

// Adds a wall with gates along a line of [x, z] points to `parts`, for mergeParts, and its tin sheets to
// `sheets`. It changes its style every few metres, and starts and ends with one of `endStyles`.
export function buildRun(
  points,
  random,
  parts,
  sheets,
  {
    styles: allStyles = WALL_STYLES,
    endStyles = END_STYLES,
    gateChance = GATE_CHANCE
  } = {}
) {
  const lengths = measure(points);
  const total = lengths.at(-1);
  const add = (...added) => parts.push(...added.map(markPart));
  let from = 0;
  while (total - from > 0.5) {
    let to = from + MIN_PIECE + random() * (MAX_PIECE - MIN_PIECE);
    if (total - to < MIN_PIECE / 2) to = total;
    const isLast = to === total;
    const styles = from === 0 || isLast ? endStyles : allStyles;
    const style = styles[Math.floor(random() * styles.length)];
    const hasGate = to - from > GATE_WIDTH + 3 && random() < gateChance && !isLast;
    const wallEnd = hasGate ? to - GATE_WIDTH : to;

    const wall = cut(points, lengths, from, wallEnd);
    add(createWallPiece(wall, style), createPillar(wall[0], 1.85));
    if (style.top === 'sheets') sheets.push(createHoardingStrip(wall, style.base));
    if (hasGate) {
      const gate = cut(points, lengths, wallEnd, to);
      const colour = GATES[Math.floor(random() * GATES.length)];
      add(createGate(gate, colour), createPillar(gate[0], 1.85));
    }
    from = to;
  }
  add(createPillar(points.at(-1), 1.85));
}

// Drawn along the same points as the physics walls in streetColliders.js.
export function createLaneWalls(lanes) {
  const random = createRandom(SEED);
  const materials = Object.fromEntries(
    Object.entries(WALL_COLOURS).map(([name, color]) => {
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 1,
        side: THREE.DoubleSide
      });
      if (KINDS[name]) wearWalls(material);
      return [
        name,
        PLASTERED.includes(name) ? chooseScan(material, 'plaster') : material
      ];
    })
  );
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
