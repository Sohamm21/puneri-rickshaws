import * as THREE from 'three';
import { box } from '../../geometry.js';
import { connectRows, createMesh, createPair } from '../street/carBuild.js';
import { pole } from '../street/pole.js';
import { PLATE_SIZE } from '../street/carAtlas.js';
import { FOLD_ENDS, getSwage } from './tempoBedPaint.js';
import { createPicturedBox, showPicture } from './tempoParts.js';
import {
  AXLES,
  BED,
  BED_RIBS,
  CAB,
  FRONT_PLATE_Y,
  REAR_PLATE_Y,
  SWAGES,
  TAIL_LAMP,
  TEMPO,
  WHEEL_RADIUS,
  WHEEL_X
} from './tempoShape.js';

const SIDES = [-1, 1];
const { bottom, floor, top, from, to, side } = BED;
const LENGTH = to - from;
const MIDDLE = (from + to) / 2;
const WALL = 0.03;
const LAMP_DEPTH = 0.05;
// The frame before the load that keeps it out of the cab.
const RACK = { top: 1.46, z: from + 0.03 };

// The outside of the right wall, with its long folds when it is near.
function createSideWall(detail) {
  const isNear = detail === 'near';
  const { heights, width } = SWAGES;
  const bends = [-0.5, -0.2, 0.2, 0.5].map((share) => share * width);
  const rows = isNear
    ? [bottom, ...heights.flatMap((y) => bends.map((away) => y + away)), top]
    : [bottom, top];
  const ends = BED_RIBS.flatMap((rib) =>
    [...FOLD_ENDS.map((away) => -away).toReversed(), ...FOLD_ENDS].map(
      (away) => rib + away
    )
  );
  const columns = isNear
    ? [from, ...ends.filter((z) => z > from && z < to), to]
    : [from, to];
  const places = rows.flatMap((y) => columns.map((z) => [z, y]));
  const wall = createMesh(
    places.map(([z, y]) => [side + (isNear ? getSwage(z, y) : 0), y, z]),
    connectRows(rows.length, columns.length),
    places.map(([z, y]) => TEMPO.atlas.getUv('bed', z, y))
  );
  // The picture slopes along the folds.
  const normals = places.flatMap(() => [1, 0, 0]);
  return wall.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
}

// Both walls and the tail board, as they are seen from outside.
function createWalls(detail) {
  const middle = (bottom + top) / 2;
  const tail = new THREE.PlaneGeometry(side * 2, top - bottom);
  showPicture(tail, 'tailBoard', [-side, bottom, side, top]);
  return [...createPair(createSideWall(detail)), tail.translate(0, middle, to)];
}

// The inside of the walls, their thick top edge, and the floor.
function createInside() {
  const height = top - floor;
  const y = floor + height / 2;
  return {
    body: [
      ...createPair(box(WALL, height, LENGTH, side - WALL / 2 - 0.013, y, MIDDLE)),
      box(side * 2, height, WALL, 0, y, to - WALL / 2 - 0.013),
      box(side * 2, 0.36, WALL, 0, floor + 0.18, from + WALL / 2),
      // Edges folded over twice.
      ...createPair(box(0.05, 0.032, LENGTH, side - 0.016, top + 0.006, MIDDLE)),
      box(side * 2 - 0.07, 0.032, 0.05, 0, top + 0.006, to - 0.016)
    ],
    floor: [
      createPicturedBox([side * 2 - 0.02, 0.03, LENGTH - 0.02], {
        top: 'planks'
      }).translate(0, floor - 0.015, MIDDLE)
    ],
    dark: [box(side * 2 - 0.04, 0.012, LENGTH - 0.04, 0, bottom + 0.004, MIDDLE)]
  };
}

// Ribs with hinges below them, hooks for the rope, and the latches of the tail board.
function createIronwork() {
  const height = top - bottom;
  const ribs = BED_RIBS.map((z) =>
    box(0.018, height - 0.03, 0.045, side + 0.006, bottom + height / 2 - 0.012, z)
  );
  const hinge = (z) =>
    new THREE.CylinderGeometry(0.013, 0.013, 0.085, 6)
      .rotateX(Math.PI / 2)
      .translate(side + 0.012, bottom - 0.008, z);
  const hooks = [-0.15, 0.42, 1.0, 1.58].map((z) =>
    pole([side - 0.01, bottom - 0.01, z], [side + 0.018, bottom - 0.035, z], 0.008)
  );
  const tailHinges = [-0.5, 0, 0.5].map((x) =>
    new THREE.CylinderGeometry(0.013, 0.013, 0.1, 6)
      .rotateZ(Math.PI / 2)
      .translate(x, bottom - 0.004, to + 0.012)
  );
  // A bar that turns over a pin holds the tail board to each corner post.
  const latch = [
    box(0.05, 0.028, 0.02, side - 0.045, top - 0.07, to + 0.012),
    pole(
      [side - 0.045, top - 0.06, to + 0.026],
      [side - 0.045, top - 0.17, to + 0.02],
      0.008
    )
  ];
  return {
    body: ribs.flatMap(createPair),
    iron: [
      ...BED_RIBS.slice(1, -1).map(hinge).flatMap(createPair),
      ...hooks.flatMap(createPair),
      ...tailHinges,
      ...latch.flatMap(createPair)
    ]
  };
}

// The frame behind the cab.
function createRack(detail) {
  const { z } = RACK;
  const radius = 0.017;
  const rods = [
    ...SIDES.map((at) => pole([at * 0.69, floor, z], [at * 0.69, RACK.top, z], radius)),
    pole([-0.7, RACK.top, z], [0.7, RACK.top, z], radius),
    pole([-0.69, 1.23, z], [0.69, 1.23, z], radius * 0.7)
  ];
  if (detail === 'near') {
    for (const x of [-0.35, 0, 0.35])
      rods.push(pole([x, 1, z], [x, RACK.top, z], radius * 0.7));
  }
  return { body: rods };
}

// The frame below the floor, the rear axle on its springs, the fuel tank and the spare wheel.
function createChassis(detail) {
  const [, rear] = AXLES;
  const parts = {
    dark: [
      ...createPair(
        box(0.06, 0.11, to - CAB.back - 0.02, 0.33, 0.545, (to + CAB.back) / 2)
      ),
      box(1.4, 0.05, 0.05, 0, 0.6, to - 0.05),
      pole([-0.6, WHEEL_RADIUS, rear], [0.6, WHEEL_RADIUS, rear], 0.035)
    ]
  };
  if (detail === 'far') return parts;
  parts.dark.push(
    // Each spring is a stack of steel leaves, bent up at both ends.
    ...[-1, 1].flatMap((end) =>
      createPair(pole([0.45, 0.335, rear], [0.45, 0.44, rear + end * 0.46], 0.022, 0.014))
    ),
    ...[-0.3, 0.35, 1.45].map((z) => box(0.62, 0.05, 0.06, 0, 0.575, z)),
    pole([0, 0.42, -0.6], [0, 0.31, rear], 0.028),
    new THREE.SphereGeometry(0.1, 8, 6).translate(0, WHEEL_RADIUS + 0.02, rear)
  );
  const tank = detail === 'near' ? 14 : 8;
  return {
    ...parts,
    plastic: [
      new THREE.CylinderGeometry(0.13, 0.13, 0.52, tank)
        .rotateX(Math.PI / 2)
        .scale(1.15, 1, 1)
        .translate(-0.53, 0.44, 0.13)
    ],
    iron: [
      box(0.24, 0.2, 0.32, 0.53, 0.46, 0.06),
      pole([0.2, 0.38, 0.4], [0.24, 0.34, 1.86], 0.022),
      ...[-0.03, 0.29].map((z) => box(0.31, 0.27, 0.018, -0.53, 0.44, z))
    ],
    tyre: [
      new THREE.CylinderGeometry(0.25, 0.25, 0.13, detail === 'near' ? 18 : 10).translate(
        0,
        0.43,
        1.5
      )
    ]
  };
}

// Curved guards over the rear wheels, with rubber flaps behind them that keep the mud low.
function createMudguards(detail) {
  const [front, rear] = AXLES;
  const pieces = detail === 'near' ? 8 : 4;
  const radius = WHEEL_RADIUS + 0.045;
  const arc = Array.from({ length: pieces + 1 }, (_, i) => {
    const angle = Math.PI * (0.9 - (i / pieces) * 0.86);
    return [Math.cos(angle) * radius + rear, Math.sin(angle) * radius + WHEEL_RADIUS];
  });
  // From above, with the right edge first.
  const points = [0.1, -0.1].flatMap((out) => arc.map(([z, y]) => [WHEEL_X + out, y, z]));
  const guard = createMesh(points, connectRows(2, arc.length));
  const lip = createMesh(
    [-0.02, 0].flatMap((down) => arc.map(([z, y]) => [WHEEL_X + 0.1, y + down, z])),
    connectRows(2, arc.length)
  );
  const flap = (z, x, width, height) =>
    box(width, height, 0.012, x, 0.13 + height / 2, z);
  return {
    rubber: [
      ...[guard, lip].flatMap(createPair),
      ...createPair(flap(rear + radius + 0.02, WHEEL_X, 0.2, 0.27)),
      ...createPair(flap(front + radius + 0.02, WHEEL_X - 0.01, 0.17, 0.2))
    ]
  };
}

// The lamps at the back in their housings, the number plates, and the striped bar that stops cars from sliding
// under. `plate` is the number of the plate in the picture.
function createRearEnd(detail, plate) {
  const [left, low] = TAIL_LAMP.outline[0];
  const [right, , , high] = [TAIL_LAMP.outline[1][0], 0, 0, TAIL_LAMP.outline[2][1]];
  const [width, height] = [right - left, high - low];
  const [x, y] = [(left + right) / 2, (low + high) / 2];
  const glass = new THREE.PlaneGeometry(width, height);
  showPicture(glass, 'tailLamp', [left, low, right, high]);
  const lamps = createPair(glass.translate(x, y, to + 0.012));
  const { width: plateWidth, height: plateHeight } = PLATE_SIZE;
  const showPlate = (geometry) =>
    showPicture(geometry, `plate${plate}`, [
      -plateWidth / 2,
      -plateHeight / 2,
      plateWidth / 2,
      plateHeight / 2
    ]);
  const createPlate = () => showPlate(new THREE.PlaneGeometry(plateWidth, plateHeight));
  const nose = TEMPO.surface.getPoint(0, FRONT_PLATE_Y)[2] - 0.034;
  return {
    tailLamp: lamps,
    plate: [
      createPlate().translate(0, REAR_PLATE_Y, to + 0.004),
      createPlate().rotateY(Math.PI).translate(0, FRONT_PLATE_Y, nose)
    ],
    dark: [
      ...createPair(
        box(width + 0.016, height + 0.016, LAMP_DEPTH, x, y, to + 0.01 - LAMP_DEPTH / 2)
      ),
      box(plateWidth + 0.012, plateHeight + 0.012, 0.012, 0, REAR_PLATE_Y, to - 0.004),
      box(
        plateWidth + 0.012,
        plateHeight + 0.012,
        0.012,
        0,
        FRONT_PLATE_Y,
        nose + 0.0075
      ),
      ...(detail === 'far' ? [] : createPair(box(0.04, 0.2, 0.03, 0.36, 0.45, to - 0.06)))
    ],
    tape: [
      createPicturedBox([1.36, 0.075, 0.04], {
        back: 'tape',
        sides: 'tape',
        top: 'planks'
      }).translate(0, 0.355, to - 0.03)
    ]
  };
}

// The middle of the red and of the amber glass of the right tail lamp.
export function findRearLamps() {
  const y = (TAIL_LAMP.outline[0][1] + TAIL_LAMP.outline[2][1]) / 2;
  return { tail: [0.655, y, to + 0.012], indicator: [0.56, y, to + 0.012] };
}

// Everything behind the cab but the load and the wheels, as parts by the name of their finish.
export function createBed(detail, plate) {
  const parts = [
    { body: createWalls(detail) },
    createInside(),
    createRack(detail),
    createChassis(detail),
    createRearEnd(detail, plate)
  ];
  if (detail !== 'far') parts.push(createMudguards(detail));
  if (detail === 'near') parts.push(createIronwork());
  return parts;
}
