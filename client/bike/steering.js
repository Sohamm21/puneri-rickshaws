import * as THREE from 'three';
import { disc } from '../geometry.js';
import { createPlate, placeParts } from '../rickshaw/mouldings.js';
import { FRONT_AXLE, GRIP, STEERING } from './measures.js';
import { createDrum, createPipe, SIDES } from './shapes.js';
import { createUpperFork } from './wheels.js';

const MIRROR = { x: 0.355, y: 1.285, z: -0.4 };

// Moves a part, made round the middle of a grip, to the grip on one side.
export function placeOnGrip(geometry, side) {
  return geometry.rotateY(-side * GRIP.sweep).translate(side * GRIP.x, GRIP.y, GRIP.z);
}

// How a point of the bike moves when the handlebar is turned left by `angle` radians, as a turn
// around STEERING.
export function getSteeringTurn(angle) {
  const rake = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    STEERING.rake
  );
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  return rake.clone().multiply(turn).multiply(rake.invert());
}

// Round mirror on a stalk, looking back past the rider.
function createMirror(side) {
  const place = (geometry) =>
    geometry
      .scale(1.25, 0.95, 1)
      .rotateX(-0.2)
      .rotateY(-side * 0.22)
      .translate(side * MIRROR.x, MIRROR.y, MIRROR.z);
  const shell = [
    [0, -0.034],
    [0.026, -0.03],
    [0.046, -0.016],
    [0.053, 0.002],
    [0.05, 0.005]
  ].map(([radius, back]) => new THREE.Vector2(radius, back));
  return {
    black: [
      createPipe(
        [
          [side * 0.205, 1.05, -0.375],
          [side * 0.225, 1.1, -0.385],
          [side * 0.285, 1.19, -0.41],
          [side * 0.345, 1.265, -0.425]
        ],
        0.0065
      ),
      place(new THREE.LatheGeometry(shell, 20).rotateX(Math.PI / 2))
    ],
    chrome: [place(disc(0.0495, 0.002, 0, 0, 0.004))]
  };
}

// Thick black bar that rises from the plate over the fork to the grips.
function createBar() {
  return SIDES.map((side) =>
    createPipe(
      [
        [side * 0.045, 1.005, -0.395, 0.018],
        [side * 0.1, 1.035, -0.402, 0.0165],
        [side * 0.165, 1.048, -0.385, 0.0135],
        [side * 0.235, 1.045, -0.36, 0.0115],
        [side * 0.365, 1.045, -0.331, 0.0115]
      ],
      0.0115,
      { sides: 12 }
    )
  );
}

// Plate over the fork that carries the bar.
function createYoke() {
  const plate = {
    black: [
      createPlate({
        halfWidth: 0.118,
        halfHeight: 0.036,
        radius: 0.028,
        back: -0.024,
        bevel: 0.004
      }),
      createPlate({
        halfWidth: 0.07,
        halfHeight: 0.05,
        radius: 0.03,
        back: -0.022,
        front: 0.004,
        bevel: 0.004
      })
    ],
    steel: SIDES.map((side) => disc(0.014, 0.008, side * 0.09, 0, 0.004))
  };
  return placeParts(plate, [0, 0.985, -0.402], STEERING.rake - Math.PI / 2);
}

// The indicators beside the headlamp, on their stalks. `roundness` is that of the ends of a capsule.
export function createFrontIndicators(roundness = 4) {
  return {
    black: SIDES.map((side) =>
      createPipe(
        [
          [side * 0.12, 0.93, -0.5],
          [side * 0.19, 0.93, -0.53]
        ],
        0.009
      )
    ),
    indicator: SIDES.map((side) =>
      new THREE.CapsuleGeometry(0.022, 0.05, roundness, 10)
        .rotateZ(Math.PI / 2)
        .scale(1, 1, 1.1)
        .translate(side * 0.2, 0.93, -0.53)
    )
  };
}

// The handlebar with its mirrors, the same on every bike, because the hands of the rider are on it.
export function createBarAndMirrors() {
  return [...SIDES.map(createMirror), createYoke(), { black: createBar() }];
}

// What holds the front of a motorbike. `cover` is that of createUpperFork.
export function createFork(cover) {
  return [
    createUpperFork(cover),
    {
      black: [
        // Hose from the brake lever to the caliper.
        createPipe(
          [
            [0.175, 1.045, -0.43],
            [0.17, 1.0, -0.47],
            [0.115, 0.8, -0.49],
            [0.115, 0.6, -0.54],
            [0.1, 0.38, FRONT_AXLE.z + 0.11]
          ],
          0.0045,
          { sides: 6 }
        )
      ]
    }
  ];
}

// Plain grips and levers, for whoever does not look from the seat.
export function createOutsideGrips() {
  const parts = SIDES.map((side) => {
    const lever = createPipe(
      [
        [-side * 0.12, 0, -0.03],
        [-side * 0.05, 0, -0.07],
        [side * 0.065, -0.006, -0.076]
      ],
      0.006,
      { sides: 6, steps: 2 }
    );
    const parts = {
      rubber: [createDrum(0.0175, -0.085, 0.085, 10)],
      black: [new THREE.BoxGeometry(0.06, 0.05, 0.05).translate(-side * 0.118, 0, 0)],
      metal: [lever]
    };
    for (const part of Object.values(parts).flat()) placeOnGrip(part, side);
    return parts;
  });
  return parts;
}
