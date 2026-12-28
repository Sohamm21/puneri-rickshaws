import * as THREE from 'three';
import { box, mergeColoured } from '../../geometry.js';
import { chooseScan } from '../../world/scans.js';
import { ARCH } from './archCurve.js';
import { createArchBody, createArchFront } from './gateArch.js';
import { createGateLeaf } from './gateLeaf.js';
import { pole } from '../../world/street/pole.js';
import { HEIGHTS } from '../../world/street/surfaces.js';

const PILLAR = { width: 1, depth: 0.8, height: 3.7, capital: 0.5 };
const PILLAR_X = ARCH.inner.halfWidth + PILLAR.width / 2;
const SIDE_PILLAR = { x: 6.1, width: 0.5, height: 2.3 };
const LEAF_HEIGHT = 2.15;
// How far the gates stand open, in radians, the left one first.
const OPEN_ANGLES = [0.95, 0.75];
const GROOVE_COUNT = 5;
const DRIVE = { from: 0.5, to: -30, width: 6.3 };
const COLOURS = {
  paint: 0xd9d8d2,
  hollow: 0x4a4038,
  rust: 0x6e3f2a,
  stone: 0xa79d8c,
  capital: 0xb5ab99,
  groove: 0x6f675b,
  shield: 0x9a9a96,
  shieldFace: 0xb4b4af,
  iron: 0x4d4642,
  paper: 0xd6d1c4,
  pinkPaper: 0xc98a94,
  drive: 0x4f4b45
};
// Torn notices on the pillars, as [x, y, width, height, tilt] from the middle of a pillar's foot.
const PAPERS = [
  [-0.2, 1.75, 0.34, 0.46, 0.05],
  [0.22, 1.35, 0.3, 0.4, -0.07],
  [-0.05, 1.05, 0.4, 0.28, 0.03]
];

// How far the gate reaches along the wall, to either side of its middle.
export const ARCH_GATE_HALF_WIDTH = SIDE_PILLAR.x + SIDE_PILLAR.width / 2;

// Curled ironwork beside a capital. `side` is -1 for the left pillar and 1 for the right one.
function createScroll(side) {
  const points = Array.from({ length: 12 }, (_, i) => {
    const radius = 0.17 - i * 0.012;
    const angle = Math.PI / 2 + i * 0.75;
    return [
      side * (PILLAR_X + PILLAR.width / 2 + 0.2 - Math.cos(angle) * radius),
      PILLAR.height - 0.25 + Math.sin(angle) * radius,
      PILLAR.depth / 2 - 0.1
    ];
  });
  return points.slice(1).map((point, i) => pole(points[i], point, 0.016));
}

// A main pillar with upright grooves in its front and back, and a plain block on top.
function createPillar(side) {
  const x = side * PILLAR_X;
  const { width, depth, height, capital } = PILLAR;
  const shaft = height - capital;
  const gap = width / (GROOVE_COUNT + 1);
  const grooves = Array.from({ length: GROOVE_COUNT }, (_, i) =>
    box(0.055, shaft - 0.55, depth + 0.012, x - width / 2 + (i + 1) * gap, shaft / 2, 0)
  );
  return {
    stone: [
      box(width, shaft, depth, x, shaft / 2, 0),
      box(width + 0.06, 0.2, depth + 0.06, x, 0.1, 0)
    ],
    groove: grooves,
    capital: [
      box(width + 0.04, 0.1, depth + 0.04, x, shaft, 0),
      box(width + 0.1, capital - 0.1, depth + 0.1, x, height - capital / 2 + 0.05, 0)
    ],
    rust: createScroll(side)
  };
}

// The low pillar beside a footgate, with a notice on it.
function createSidePillar(side) {
  const { x, width, height } = SIDE_PILLAR;
  return {
    stone: [box(width, height, width, side * x, height / 2, 0)],
    capital: [box(width + 0.08, 0.14, width + 0.08, side * x, height, 0)],
    paper: [box(0.36, 0.5, 0.012, side * x, 1.5, width / 2 + 0.006)],
    pinkPaper: [box(0.38, 0.36, 0.012, side * x, 1.02, width / 2 + 0.006)]
  };
}

// The notices stuck on one main pillar.
function createPapers(side) {
  const sheets = PAPERS.map(([x, y, width, height, tilt]) =>
    new THREE.BoxGeometry(width, height, 0.012)
      .rotateZ(tilt * side)
      .translate(side * (PILLAR_X + x), y, PILLAR.depth / 2 + 0.014)
  );
  return { paper: sheets.slice(0, 2), pinkPaper: sheets.slice(2) };
}

// The two big gates, swung open into the grounds, and a closed footgate on either side.
function createGates() {
  const hinge = ARCH.inner.halfWidth - 0.04;
  const [leftAngle, rightAngle] = OPEN_ANGLES;
  const hang = (width, angle, x) =>
    createGateLeaf(width, LEAF_HEIGHT).map((geometry) =>
      geometry.rotateY(angle).translate(x, 0, 0)
    );
  const footgateFrom = PILLAR_X + PILLAR.width / 2;
  const footgateWidth = SIDE_PILLAR.x - SIDE_PILLAR.width / 2 - footgateFrom;
  return {
    iron: [
      ...hang(hinge - 0.1, leftAngle, -hinge),
      ...hang(hinge - 0.1, Math.PI - rightAngle, hinge),
      ...hang(footgateWidth, 0, footgateFrom),
      ...hang(footgateWidth, Math.PI, -footgateFrom)
    ]
  };
}

// A plain stone shield of the given width, whose point is at y = 0. The real crest is left out.
function createShieldPlate(width, depth) {
  const half = width / 2;
  const height = width * 1.25;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(half, height * 0.25, half, height * 0.6);
  shape.lineTo(half, height * 0.95);
  shape.quadraticCurveTo(half * 0.5, height * 0.9, 0, height);
  shape.quadraticCurveTo(-half * 0.5, height * 0.9, -half, height * 0.95);
  shape.lineTo(-half, height * 0.6);
  shape.quadraticCurveTo(-half, height * 0.25, 0, 0);
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 5
  }).translate(0, 0, -depth / 2);
}

// The arch gate of Fergusson College, modelled on photos of the real one. Its middle is at the origin
// and its front looks along z.
export function createCollegeGate() {
  const archBody = createArchBody();
  for (const geometry of Object.values(archBody).flat()) {
    geometry.translate(0, PILLAR.height, 0);
  }
  const crown = PILLAR.height + ARCH.outer.rise;
  const driveLength = DRIVE.from - DRIVE.to;
  const driveMiddle = (DRIVE.from + DRIVE.to) / 2;
  const gate = mergeColoured(COLOURS, [
    archBody,
    ...[-1, 1].flatMap((side) => [
      createPillar(side),
      createSidePillar(side),
      createPapers(side)
    ]),
    createGates(),
    {
      shield: [createShieldPlate(0.84, 0.14).translate(0, crown - 0.12, 0)],
      shieldFace: [createShieldPlate(0.68, 0.18).translate(0, crown - 0.02, 0)],
      drive: [
        new THREE.PlaneGeometry(DRIVE.width, driveLength)
          .rotateX(-Math.PI / 2)
          .translate(0, HEIGHTS.sideStreet, driveMiddle)
      ]
    }
  ]);
  gate.children.forEach(({ material }) => chooseScan(material, 'plaster'));
  const front = createArchFront();
  front.position.y = PILLAR.height;
  return gate.add(front);
}
