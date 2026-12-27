import * as THREE from 'three';
import { arch, box, loft, mergeColoured } from '../../geometry.js';
import { createContactShadow } from '../contactShadow.js';
import { pole } from './pole.js';

const SIDES = [-1, 1];
const AXLES = [-1.16, 1.14];
const WHEEL_X = 0.72;
const COLOURS = {
  glass: 0x10171b,
  chrome: 0xb9bdc0,
  lamp: 0xe3e6e6,
  tailLamp: 0x8f1410,
  plate: 0xd9d9d2,
  dark: 0x17181a,
  tyre: 0x1b1b1c,
  rim: 0x8d9194
};

// Bodywork through arch-shaped slices of [z, halfWidth, bottom, top], from front to back.
function createShell(slices, roundness, segments) {
  const profile = arch(roundness, segments);
  return loft(
    slices.map(([z, halfWidth, bottom, top]) =>
      profile.map(([across, up]) => [across * halfWidth, bottom + up * (top - bottom), z])
    )
  );
}

function wheelDisc(radius, width, x, z, height = radius, sides = 14) {
  return new THREE.CylinderGeometry(radius, radius, width, sides)
    .rotateZ(Math.PI / 2)
    .translate(x, height, z);
}

function createWheels() {
  const places = SIDES.flatMap((side) => AXLES.map((z) => [side, z]));
  return {
    // A dark ring just proud of the bodywork reads as an open wheel arch.
    dark: places.map(([side, z]) => wheelDisc(0.35, 0.02, side * 0.822, z, 0.31)),
    tyre: places.map(([side, z]) => wheelDisc(0.29, 0.24, side * WHEEL_X, z)),
    rim: places.map(([side, z]) => wheelDisc(0.18, 0.25, side * WHEEL_X, z, 0.29))
  };
}

function createBody() {
  const lower = createShell(
    [
      [-1.88, 0.6, 0.32, 0.33],
      [-1.87, 0.66, 0.32, 0.6],
      [-1.78, 0.76, 0.24, 0.74],
      [-1.5, 0.81, 0.2, 0.84],
      [-1, 0.825, 0.2, 0.94],
      [0, 0.83, 0.2, 0.98],
      [1.2, 0.825, 0.2, 1.01],
      [1.66, 0.8, 0.22, 0.99],
      [1.82, 0.75, 0.24, 0.9],
      [1.87, 0.68, 0.26, 0.8],
      [1.88, 0.62, 0.26, 0.27]
    ],
    0.34,
    14
  );
  const roof = createShell(
    [
      [-0.52, 0.5, 1.36, 1.37],
      [-0.36, 0.55, 1.36, 1.45],
      [0.2, 0.56, 1.36, 1.5],
      [1, 0.55, 1.36, 1.48],
      [1.34, 0.51, 1.34, 1.42],
      [1.42, 0.48, 1.34, 1.35]
    ],
    0.5,
    10
  );
  const pillars = SIDES.flatMap((side) => [
    pole([side * 0.7, 0.92, -1.0], [side * 0.53, 1.39, -0.42], 0.035),
    pole([side * 0.71, 0.95, 0.3], [side * 0.57, 1.4, 0.3], 0.04),
    pole([side * 0.64, 0.95, 1.52], [side * 0.5, 1.39, 1.28], 0.065)
  ]);
  return { body: [lower, roof, ...pillars, ...createMirrors()] };
}

function createMirrors() {
  return SIDES.map((side) => box(0.16, 0.11, 0.08, side * 0.86, 1.0, -0.72));
}

function createWindows() {
  return createShell(
    [
      [-1.06, 0.66, 0.88, 0.89],
      [-0.75, 0.68, 0.88, 1.16],
      [-0.44, 0.67, 0.88, 1.39],
      [0.3, 0.67, 0.88, 1.45],
      [1.2, 0.66, 0.88, 1.43],
      [1.5, 0.64, 0.88, 1.15],
      [1.66, 0.62, 0.88, 0.98]
    ],
    0.5,
    10
  );
}

function createTrim() {
  return {
    dark: [
      box(1.0, 0.14, 0.05, 0, 0.42, -1.86),
      box(0.62, 0.07, 0.05, 0, 0.62, -1.86),
      box(1.2, 0.09, 0.05, 0, 0.33, 1.87),
      // Door gaps and sills.
      ...SIDES.flatMap((side) => [
        ...[-0.62, 0.3, 1.02].map((z) => box(0.006, 0.52, 0.008, side * 0.826, 0.6, z)),
        box(0.02, 0.07, 1.7, side * 0.825, 0.24, 0)
      ])
    ],
    chrome: SIDES.flatMap((side) =>
      [-0.05, 0.82].map((z) => box(0.03, 0.025, 0.15, side * 0.83, 0.78, z))
    ),
    lamp: SIDES.map((side) =>
      new THREE.SphereGeometry(1, 8, 6)
        .scale(0.16, 0.085, 0.12)
        .translate(side * 0.56, 0.66, -1.77)
    ),
    tailLamp: SIDES.map((side) =>
      new THREE.SphereGeometry(1, 8, 6)
        .scale(0.09, 0.15, 0.1)
        .translate(side * 0.67, 0.8, 1.78)
    ),
    plate: [-1.89, 1.885].map((z) => box(0.44, 0.1, 0.015, 0, 0.5, z))
  };
}

// An ordinary hatchback, nose towards -z. Shiny and dull parts are separate meshes.
export function createCar(colour) {
  const wheels = createWheels();
  const { dark, plate, ...shinyTrim } = createTrim();
  const shiny = mergeColoured(
    { ...COLOURS, body: colour },
    [createBody(), { glass: [createWindows()] }, shinyTrim],
    0.28
  );
  const dull = mergeColoured(COLOURS, [wheels, { dark, plate }], 0.8);
  const car = new THREE.Group();
  car.add(
    ...shiny.children,
    ...dull.children,
    createContactShadow(2.5, 4.9, { y: 0.045, strength: 0.75 })
  );
  return car;
}

// The same outline with a tenth of the triangles, for cars down the street.
export function createDistantCar(colour) {
  const segments = 4;
  const car = {
    body: [
      createShell(
        [
          [-1.87, 0.64, 0.3, 0.58],
          [-1.5, 0.81, 0.2, 0.84],
          [-1, 0.825, 0.2, 0.94],
          [1.2, 0.825, 0.2, 1.01],
          [1.87, 0.7, 0.26, 0.84]
        ],
        0.34,
        segments
      ),
      createShell(
        [
          [-0.5, 0.52, 1.36, 1.4],
          [0.2, 0.56, 1.36, 1.5],
          [1.4, 0.5, 1.34, 1.38]
        ],
        0.5,
        segments
      )
    ],
    glass: [
      createShell(
        [
          [-1.06, 0.66, 0.88, 0.89],
          [-0.44, 0.67, 0.88, 1.39],
          [1.2, 0.66, 0.88, 1.43],
          [1.66, 0.62, 0.88, 0.98]
        ],
        0.5,
        segments
      )
    ],
    tyre: SIDES.flatMap((side) =>
      AXLES.map((z) => wheelDisc(0.3, 0.14, side * 0.77, z, 0.3, 6))
    ),
    lamp: SIDES.map((side) => box(0.26, 0.12, 0.06, side * 0.52, 0.66, -1.84)),
    tailLamp: SIDES.map((side) => box(0.14, 0.26, 0.08, side * 0.62, 0.8, 1.84))
  };
  return mergeColoured({ ...COLOURS, body: colour }, [car], 0.4);
}
