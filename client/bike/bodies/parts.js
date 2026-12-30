import * as THREE from 'three';
import { disc, loft } from '../../geometry.js';
import { createPlate, placeParts } from '../../rickshaw/mouldings.js';
import { DISPLAY } from '../display.js';
import { createHull, createPatch, createPipe, liftOff, SIDES } from '../shapes.js';
import {
  createFrontWheel,
  createLowerFork,
  createRearWheel,
  createSwingarm
} from '../wheels.js';

// Parts that several bodies have. All sizes are in metres. x is right, y is up and -z is the front.

export const range = (count) => Array.from({ length: count }, (_, i) => i);

// Something round that looks forward or, with `isBack`, backward, from an `outline` of [radius, metres behind its face].
export function turnAhead(outline, { x = 0, y, z, segments = 24, isBack = false }) {
  const points = outline.map(([radius, behind]) => new THREE.Vector2(radius, behind));
  const turned = new THREE.LatheGeometry(points, segments).rotateX(Math.PI / 2);
  return (isBack ? turned.rotateY(Math.PI) : turned).translate(x, y, z);
}

// Old headlamp: a painted bowl with a chrome ring round its glass, on two arms from the fork.
export function createRoundLamp({ y, z, radius, hasPeak = false }) {
  const place = { y, z };
  const bowl = [
    [radius, 0],
    [radius * 1.02, 0.02],
    [radius * 0.98, 0.055],
    [radius * 0.82, 0.1],
    [radius * 0.5, 0.135],
    [0.001, 0.148]
  ];
  const peak = range(2).map((row) =>
    range(11).map((i) => {
      const angle = Math.PI * (0.08 + (0.84 * i) / 10);
      const reach = radius * 1.04;
      return [
        Math.cos(angle) * reach,
        y + Math.sin(angle) * reach + row * -0.006,
        z + 0.004 - row * 0.05 * Math.sin(angle) ** 0.6
      ];
    })
  );
  return {
    gloss: [turnAhead(bowl, place)],
    chrome: [
      turnAhead(
        [
          [radius * 0.86, 0.002],
          [radius * 0.92, -0.009],
          [radius * 1.02, -0.006],
          [radius * 1.05, 0.006],
          [radius * 1.02, 0.014]
        ],
        place
      ),
      // The cap in front of the bulb.
      turnAhead(
        [
          [0.0005, -0.0215],
          [radius * 0.17, -0.0195],
          [radius * 0.2, -0.016]
        ],
        { ...place, segments: 14 }
      ),
      ...(hasPeak ? [loft(peak)] : [])
    ],
    lamp: [
      turnAhead(
        [
          [0.0005, -0.018],
          [radius * 0.5, -0.0135],
          [radius * 0.88, 0]
        ],
        place
      )
    ],
    black: SIDES.map((side) =>
      createPipe(
        [
          [side * 0.095, y - 0.01, -0.45],
          [side * (radius + 0.012), y, z + 0.075],
          [side * (radius - 0.004), y, z + 0.04]
        ],
        0.0095
      )
    )
  };
}

// Holds the number plate of createFrontPlate at the fork, for a bike without a cowl round it.
export function createPlateHolder({ y, z, tilt = 0.2 }) {
  return {
    black: [
      new THREE.BoxGeometry(0.2, 0.104, 0.005).rotateX(-tilt).translate(0, y, z + 0.0045),
      new THREE.BoxGeometry(0.05, 0.02, 0.13).translate(0, y + 0.02, z + 0.07)
    ]
  };
}

// Two round clocks above a round lamp. From the seat the display hides them, see handlebar.js.
export function createClocks() {
  const clocks = {
    black: SIDES.map((side) =>
      createPlate({
        halfWidth: 0.046,
        halfHeight: 0.046,
        radius: 0.0455,
        back: -0.095,
        front: -0.045,
        bevel: 0.01,
        cornerSteps: 3,
        at: [side * 0.054, -0.02]
      })
    ),
    chrome: SIDES.map((side) => disc(0.0475, 0.006, side * 0.054, -0.02, -0.046)),
    rubber: SIDES.map((side) => disc(0.041, 0.004, side * 0.054, -0.02, -0.0415))
  };
  return placeParts(clocks, DISPLAY.place, -DISPLAY.tilt);
}

// Round tail lamp with its chrome ring, above the number plate.
export function createRoundTailLamp({ y, z, radius }) {
  const place = { y, z, isBack: true };
  return {
    tailLamp: [
      turnAhead(
        [
          [0.0005, -0.016],
          [radius * 0.6, -0.013],
          [radius * 0.92, 0]
        ],
        place
      )
    ],
    chrome: [
      turnAhead(
        [
          [radius * 0.88, 0.002],
          [radius, -0.006],
          [radius * 1.1, 0.004],
          [radius * 1.08, 0.05],
          [radius * 0.7, 0.08],
          [0.0005, 0.085]
        ],
        place
      )
    ]
  };
}

// A cushion of the seat with a piping along its lower edge, and seams at some shares `seams` along.
export function createCushion(slices, { roundness = 0.55, seams = [], rows = 12 } = {}) {
  const surface = createHull(slices, roundness);
  return {
    seat: [createPatch(surface, { steps: [14, rows] })],
    dark: [
      ...seams.map((along) =>
        createPatch(surface, {
          across: [-0.9, 0.9],
          along: [along, along + 0.01],
          steps: [14, 1],
          lift: 0.0022
        })
      ),
      ...SIDES.map((side) =>
        createPipe(
          range(9).map((i) => liftOff(surface, side * 0.985, 0.04 + i * 0.115, 0.001)),
          0.0045,
          { sides: 5, steps: 1 }
        )
      )
    ]
  };
}

// The seat of the classic bike in two pieces with a step between them.
export const RIDER_CUSHION = [
  [0.02, 0.06, 0.785, 0.835],
  [0.1, 0.108, 0.775, 0.838],
  [0.26, 0.138, 0.775, 0.838],
  [0.39, 0.14, 0.785, 0.85],
  [0.455, 0.125, 0.795, 0.874],
  [0.475, 0.06, 0.81, 0.86]
];

// A stripe along a surface of the bodywork, between two shares `across` it.
export const createStripe = (
  surface,
  across,
  { along = [0.06, 0.97], lift = 0.0035 } = {}
) => createPatch(surface, { across, along, steps: [2, 14], lift });

// A thin round line along a surface at one share `across` it.
export const createLine = (surface, across, along = [0.06, 0.95], radius = 0.0045) =>
  createPipe(
    range(10).map((i) =>
      liftOff(surface, across, along[0] + ((along[1] - along[0]) * i) / 9, 0.001)
    ),
    radius,
    { sides: 5, steps: 1 }
  );

// Rubber on both flanks of the tank, where the knees are.
export const createKneePads = (tank, along = [0.5, 0.84]) =>
  SIDES.map((side) =>
    createPatch(tank, {
      across: [side * 0.52, side * 0.86],
      along,
      steps: [4, 7],
      lift: 0.006
    })
  );

// The parts of a motorbike that most bodies have in common.
export function createRunningGear({
  wheels = 'cast',
  frontMudguard,
  hasDrum = false
} = {}) {
  return {
    lowerFork: [createLowerFork(frontMudguard, hasDrum)],
    swingarm: [createSwingarm()],
    frontWheel: createFrontWheel(wheels, hasDrum),
    rearWheel: createRearWheel(wheels)
  };
}
