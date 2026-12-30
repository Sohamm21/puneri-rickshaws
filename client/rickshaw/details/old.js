import * as THREE from 'three';
import { box, cushion, loft } from '../../geometry.js';
import { createPassengerPanel } from '../cabin.js';
import { HEADLIGHT } from '../front.js';
import { getRoofY } from '../hood.js';
import { TYRE } from '../wheels.js';
import { createRoofRail, range, strip } from './shared.js';

const ROPE = { colour: 0x9b8a63, finish: [0.95, 0] };
const RUSTY = { colour: 0x5b4336, finish: [0.85, 0.2] };
const CARRIER = { halfWidth: 0.43, front: -0.18, back: 0.82, height: 0.07 };

// Strip of silver tape in front of a lamp, `turn` radians from level.
function createTape(x, y, z, length, turn) {
  return {
    geometry: box(length, 0.036, 0.002, 0, 0, 0).rotateZ(turn).translate(x, y, z),
    colour: 0x8f9290,
    finish: [0.42, 0.35]
  };
}

// A piece of another cloth sewn over a tear in the roof, `turn` radians askew.
function createRoofPatch([x, z], [width, length], turn, colour) {
  const steps = range(7).map((i) => i / 6 - 0.5);
  const rows = steps.map((along) =>
    steps.map((across) => {
      const [right, back] = [across * width, along * length];
      const placeX = x + right * Math.cos(turn) - back * Math.sin(turn);
      const placeZ = z + right * Math.sin(turn) + back * Math.cos(turn);
      return [placeX, getRoofY(placeX, placeZ) + 0.007, placeZ];
    })
  );
  return { geometry: loft(rows), colour, finish: [0.92, 0] };
}

// The carrier with a bald tyre and a bundle in a blue sheet, held by ropes.
function createLoad() {
  const { halfWidth, front, back, height } = CARRIER;
  const middle = (front + back) / 2;
  const corners = [
    [-halfWidth, front],
    [halfWidth, front],
    [halfWidth, middle],
    [halfWidth, back],
    [-halfWidth, back],
    [-halfWidth, middle],
    [-halfWidth, front]
  ];
  const floorY = getRoofY(0, middle) + 0.03;
  const outline = [...TYRE, ...TYRE.map(([radius, x]) => [radius, -x]).reverse()];
  const tyre = new THREE.LatheGeometry(
    [...outline, outline[0]].map(([radius, x]) => new THREE.Vector2(radius * 1.05, -x)),
    20
  )
    .rotateX(-0.16)
    .translate(-0.14, floorY + 0.065, 0.53);
  const bundle = cushion(0.56, 0.17, 0.34, 0, 0, 0)
    .rotateY(0.12)
    .translate(0.04, floorY + 0.07, 0.07);
  const createRope = (z, top) => ({
    geometry: strip(
      [
        [-halfWidth, floorY + 0.02, z],
        [-0.27, floorY + top, z],
        [0.05, floorY + top + 0.012, z],
        [0.3, floorY + top, z],
        [halfWidth, floorY + 0.02, z]
      ],
      0.007,
      { steps: 3 }
    ),
    ...ROPE
  });
  const rails = createRoofRail(corners, height, 0.0095);
  return [
    ...rails.map((geometry) => ({ geometry, ...RUSTY })),
    { geometry: tyre, colour: 0x232323, finish: [0.95, 0] },
    { geometry: bundle, colour: 0x2f5475, finish: [0.6, 0], wear: 0.3 },
    createRope(-0.02, 0.158),
    createRope(0.16, 0.158),
    createRope(0.54, 0.135)
  ].map((part) => ({ ...part, isRigid: true }));
}

// Worn out but driving: a side panel of another auto, patches on the hood, tape on a lamp, and its spare tyre on a
// carrier with somebody's bundle.
export function createOld() {
  const donor = { colour: 0x54797c, finish: [0.6, 0], wear: 0.9 };
  const lampZ = HEADLIGHT.z - 0.0125;
  return [
    ...createPassengerPanel(-1).map((geometry) => ({
      geometry: geometry.translate(-0.004, 0, 0),
      ...donor
    })),
    ...createLoad(),
    createRoofPatch([-0.36, -0.42], [0.26, 0.2], 0.2, 0x6b4a3a),
    createRoofPatch([0.4, 0.98], [0.2, 0.2], -0.3, 0x39434d),
    createTape(-HEADLIGHT.x, HEADLIGHT.y, lampZ, 0.15, 0.7),
    createTape(-HEADLIGHT.x, HEADLIGHT.y, lampZ - 0.002, 0.15, -0.8),
    // Holds the bumper.
    ...[0.3, 0.33].map((x) => ({
      geometry: strip(
        [
          [x, 0.44, 1.312],
          [x, 0.41, 1.338],
          [x, 0.31, 1.336],
          [x, 0.29, 1.3]
        ],
        0.007
      ),
      ...ROPE,
      isRigid: true
    }))
  ];
}
