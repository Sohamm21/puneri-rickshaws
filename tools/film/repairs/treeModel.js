import * as THREE from 'three';
import { loft } from '../../../client/geometry.js';
import { createTreeModel as createGameTree } from '../../../client/world/street/treeModel.js';
import { growTree } from '../../../client/world/street/treeGrowth.js';
import { easeBetween, lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { TREE_TRUNK_RADIUS } from '../../../shared/street/streetLayout.js';

const SIDES = 72;
const ROW = 0.022;
// Above this nobody looks from close by, and the rows are further apart.
const FINE_UP_TO = 1.6;
const COARSE_ROW = 0.12;
// The trunk of the game has flat sides, which this one has to hide.
const WIDER = 1.05;
// How thick and how ridged the trunk is at each height, as in client/world/street/treeModel.js.
const FOOT = [
  [0, 1.55, 0.2],
  [0.2, 1.22, 0.14],
  [0.55, 1.06, 0.08],
  [1.1, 1, 0.05]
];
// Heights of the bands of paint.
const RED_TOP = 0.55;
const WHITE_TOP = 1.1;
const COLOURS = { bark: 0x4a3e33, red: 0x7e382e, white: 0xb9b2a4, dirt: 0x4b3f33 };

// Soft bumps from -1 to 1 that go round the trunk without a seam.
function createBumps(seed) {
  const random = createRandom(seed);
  const waves = Array.from({ length: 22 }, (_, i) => ({
    around: 1 + Math.floor(random() * (4 + i * 1.6)),
    up: (random() - 0.5) * (4 + i * 3.2),
    phase: random() * Math.PI * 2,
    share: 1 / (1 + i * 0.28)
  }));
  const whole = waves.reduce((sum, { share }) => sum + share, 0) * 0.45;
  return (angle, height) =>
    waves.reduce(
      (sum, { around, up, phase, share }) =>
        sum + share * Math.sin(angle * around + height * up + phase),
      0
    ) / whole;
}

// The thickness and the ridges at a height, without corners between the rows of the game.
function readFoot(rows, height) {
  const next = rows.findIndex(([y]) => y > height);
  if (next < 0) return rows.at(-1).slice(1);
  const [from, to] = [rows[next - 1], rows[next]];
  const share = (height - from[0]) / (to[0] - from[0]);
  return [1, 2].map((i) => lerp(from[i], to[i], share));
}

// The colour of the trunk at a place: old paint that has worn off in patches, with bark and dirt below it.
function paintTrunk(colours, height, wear, edge) {
  const colour = colours.bark.clone();
  const [red, white] = [RED_TOP + edge * 0.02, WHITE_TOP + edge * 0.045].map(
    (top) => 1 - easeBetween(top - 0.02, top + 0.02, height)
  );
  const isLeft = easeBetween(0.75, 0.35, wear + easeBetween(0.7, 1.2, height) * 0.2);
  colour.lerp(colours.white, white * isLeft);
  colour.lerp(colours.red, red * easeBetween(0.8, 0.4, wear));
  return colour.lerp(colours.dirt, easeBetween(0.3, 0, height) * 0.65);
}

// A round trunk with bark, for a camera that stands beside it.
function createTrunk({ trunkAt }, { trunk, seed }) {
  const rows = [...FOOT, [trunk.height * 0.62, 0.92, 0.05], [trunk.height, 0.8, 0]];
  const [ridges, wear, edges] = [1, 2, 3].map((i) => createBumps(seed + i));
  const colours = Object.fromEntries(
    Object.entries(COLOURS).map(([name, value]) => [name, new THREE.Color(value)])
  );
  const painted = [];
  const heights = [];
  for (let y = 0; y < trunk.height; y += y < FINE_UP_TO ? ROW : COARSE_ROW)
    heights.push(y);
  const shape = loft(
    heights.map((height) => {
      const [x, y, z] = trunkAt(height);
      const [thickness, lobes] = readFoot(rows, height);
      return Array.from({ length: SIDES + 1 }, (_, side) => {
        const angle = (-(side % SIDES) / SIDES) * Math.PI * 2;
        const ridge = 1 + lobes * Math.cos(angle * 3 + 1);
        // Bark cracks along the trunk, so its bumps are far longer than wide.
        const bark = ridges(angle * 2, height * 0.35) * 0.011;
        const radius = thickness * TREE_TRUNK_RADIUS * ridge * WIDER + bark;
        const edge = edges(angle, height * 0.1);
        painted.push(...paintTrunk(colours, height, wear(angle, height), edge).toArray());
        return [x - Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];
      });
    })
  );
  shape.setAttribute('color', new THREE.Float32BufferAttribute(painted, 3));
  return shape;
}

// The tree of the game with a better trunk round its own one, as long as it is near. The film camera draws this one
// instead: see server.js.
export function createTreeModel(kind, leafMaterial, isNear) {
  const model = createGameTree(kind, leafMaterial, isNear);
  if (!isNear) return model;
  const [wood] = model.children;
  const trunk = createTrunk(growTree(kind, createRandom(kind.seed)), kind);
  return model.add(new THREE.Mesh(trunk, wood.material));
}
