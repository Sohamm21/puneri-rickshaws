import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { chooseScan } from '../../world/scans.js';
import { bar, createSignFace } from '../../world/street/landmarkParts.js';
import { HEIGHTS } from '../../world/street/heights.js';
import { pole } from '../../world/street/pole.js';

const COLOURS = {
  white: 0xdedbd2,
  red: 0xa3352a,
  door: 0xb98a2e,
  roof: 0x8f3b2c,
  tin: 0x8f9494,
  blue: 0x3f86b0,
  shade: 0x2a2522,
  plinth: 0x8b8478,
  paving: 0x8d7f70,
  bell: 0x5f5138,
  bulb: 0xffcf8a
};
const SIDES = [-1, 1];
// The hall at the end of the yard and the veranda around it.
const HALL = { front: -30, width: 11, depth: 12, plinth: 0.45, eaves: 5.2, ridge: 7.4 };
const VERANDA = { reach: 2.8, low: 2.7, high: 3.9 };
// The white tower beside the way in.
const TOWER = { x: -8.2, z: -4.2, width: 4.2, depth: 3.4, height: 9 };
const BELL = { x: 5.6, z: -21, width: 1.7, height: 3.2 };

// A slope between four [x, y, z] corners that is seen from both sides, because it has a thickness.
function createSlope([a, b, c, d]) {
  const lower = (corner) => [corner[0], corner[1] - 0.08, corner[2]];
  const face = (corners) => [0, 1, 2, 0, 2, 3].flatMap((i) => corners[i]);
  const geometry = new THREE.BufferGeometry();
  const points = [...face([a, b, c, d]), ...face([d, c, b, a].map(lower))];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// The hall with its grey gable, and the red roof of the veranda on blue posts.
function createHall() {
  const { front, width, depth, plinth, eaves, ridge } = HALL;
  const { reach, low, high } = VERANDA;
  const [half, back, middle] = [width / 2, front - depth, front - depth / 2];
  const [outer, outerFront] = [half + reach, front + reach];
  const gable = new THREE.ExtrudeGeometry(
    new THREE.Shape([
      new THREE.Vector2(-half, eaves),
      new THREE.Vector2(half, eaves),
      new THREE.Vector2(0, ridge)
    ]),
    { depth, bevelEnabled: false }
  ).translate(0, 0, back);
  const posts = [-1, -0.6, -0.2, 0.2, 0.6, 1].map((share) => share * (outer - 0.3));
  const post = (x, z) => pole([x, 0, z], [x, low + 0.05, z], 0.09);
  return {
    plinth: [
      box(outer * 2, plinth, depth + reach * 2, 0, plinth / 2, middle),
      box(3, plinth / 2, 0.8, 0, plinth / 4, outerFront + 0.4)
    ],
    shade: [box(width - 0.4, high, depth - 0.4, 0, high / 2 + plinth, middle)],
    tin: [box(width, eaves - high, depth, 0, (eaves + high) / 2, middle), gable],
    roof: [
      createSlope([
        [-outer, low, outerFront],
        [outer, low, outerFront],
        [half, high, front],
        [-half, high, front]
      ]),
      ...SIDES.map((side) => {
        const corners = [
          [side * outer, low, outerFront],
          [side * outer, low, back - reach],
          [side * half, high, back],
          [side * half, high, front]
        ];
        return createSlope(side > 0 ? corners : corners.reverse());
      })
    ],
    blue: [
      ...posts.map((x) => post(x, outerFront - 0.3)),
      ...SIDES.flatMap((side) =>
        [-4, -9].map((z) => post(side * (outer - 0.3), front + z))
      ),
      box(outer * 2 - 0.6, 0.12, 0.12, 0, low - 0.05, outerFront - 0.3),
      ...SIDES.map((side) =>
        box(outer - 2.2, 0.07, 0.07, side * (outer + 1.6) * 0.5, 1.25, outerFront - 0.3)
      ),
      // Slats along the front of the hall, with the way in between them.
      ...Array.from({ length: 12 }, (_, i) => (i - 5.5) * 0.85)
        .filter((x) => Math.abs(x) > 1)
        .map((x) => box(0.08, 2.4, 0.06, x, plinth + 1.2, front - 0.15))
    ],
    bulb: [-3.4, 0, 3.4].map((x) => box(0.7, 0.07, 0.12, x, high - 0.45, front + 0.3))
  };
}

// The narrow white tower with red bands, two closed windows and a yellow door in a red frame.
function createTower() {
  const { x, z, width, depth, height } = TOWER;
  const front = z + depth / 2;
  const band = (y, thickness) => box(width + 0.16, thickness, depth + 0.16, x, y, z);
  return {
    white: [box(width, height, depth, x, height / 2, z)],
    red: [
      band(4.75, 0.14),
      band(5.75, 0.14),
      band(8, 0.16),
      ...SIDES.map((side) => box(0.22, 3.2, 0.12, x + side * 0.95, 1.6, front + 0.05)),
      box(2.12, 0.22, 0.12, x, 3.2, front + 0.05)
    ],
    door: [box(1.7, 3.1, 0.06, x, 1.55, front + 0.02)],
    plinth: SIDES.map((side) => box(0.75, 1.5, 0.06, x + side * 0.6, 6.75, front + 0.02)),
    shade: [-1.4, -0.7, 0, 0.7, 1.4].map((slot) =>
      box(0.32, 0.45, 0.06, x + slot, 8.5, front + 0.02)
    )
  };
}

// A bell that hangs in a blue frame in the yard.
function createBell() {
  const { x, z, width, height } = BELL;
  const half = width / 2;
  return {
    blue: [
      ...SIDES.map((side) => box(0.12, height, 0.12, x + side * half, height / 2, z)),
      bar([x - half, height], [x + half, height], 0.12, 0.12, z)
    ],
    bell: [
      new THREE.CylinderGeometry(0.16, 0.36, 0.55, 12).translate(x, height - 0.65, z),
      new THREE.SphereGeometry(0.16, 10, 6).translate(x, height - 0.38, z),
      box(0.05, 0.3, 0.05, x, height - 0.2, z)
    ]
  };
}

// Jangli Maharaj Mandir, simplified from photos of the real one: a yard, a hall with a veranda under a red
// roof, a bell and a white tower. The origin is the middle of its gate, and its front looks along z.
export function createJangliMaharaj() {
  const yard = new THREE.PlaneGeometry(26, 45)
    .rotateX(-Math.PI / 2)
    .translate(0, HEIGHTS.joinedLane, -22.3);
  const temple = mergeColoured(COLOURS, [
    { paving: [yard] },
    createHall(),
    createTower(),
    createBell()
  ]);
  temple.children.forEach(({ material }) => chooseScan(material, 'plaster'));
  const [left, right] = SIDES.map((side) => TOWER.x + side * (TOWER.width / 2 - 0.05));
  return temple.add(
    createSignFace({
      outline: [
        [left, 4.86],
        [right, 4.86],
        [right, 5.64],
        [left, 5.64]
      ],
      z: TOWER.z + TOWER.depth / 2 + 0.09,
      background: '#dedbd2',
      words: [
        {
          text: 'जंगली महाराज मंदिर',
          x: TOWER.x,
          y: 5.24,
          size: 0.46,
          colour: '#a3352a'
        }
      ]
    })
  );
}
