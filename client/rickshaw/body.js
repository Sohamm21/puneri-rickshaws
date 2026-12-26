import * as THREE from 'three';
import { RICKSHAW } from '../../shared/config.js';
import {
  arch,
  box,
  disc,
  limb,
  loft,
  mergeParts,
  sidePanel,
  sphere,
  tube,
  wrap
} from './geometry.js';

// All sizes are in metres. x is right, y is up and -z is the front.
const SIDE_X = 0.62;
const PANEL_X = SIDE_X - 0.01;
const SIDES = [-1, 1];

function createPassengerPanelShape() {
  const rearWheelZ = RICKSHAW.wheelbase / 2;
  const floorY = 0.3;
  const archRadius = 0.27;
  const archAngle = Math.asin((floorY - RICKSHAW.wheelRadius) / archRadius);

  const shape = new THREE.Shape();
  shape.moveTo(0.14, floorY);
  shape.absarc(
    rearWheelZ,
    RICKSHAW.wheelRadius,
    archRadius,
    Math.PI - archAngle,
    archAngle,
    true
  );
  shape.lineTo(1.27, 0.84);
  shape.lineTo(0.42, 0.84);
  shape.quadraticCurveTo(0.16, 0.82, 0.14, 0.52);
  shape.closePath();
  return shape;
}

function createHoodSideShape() {
  const shape = new THREE.Shape();
  shape.moveTo(0.78, 0.82);
  shape.lineTo(1.2, 0.82);
  shape.lineTo(1.2, 1.56);
  shape.lineTo(0.42, 1.56);
  shape.quadraticCurveTo(0.74, 1.4, 0.78, 0.82);
  return shape;
}

function createRoof() {
  const profile = arch(0.5);
  const ribs = [
    { z: -0.84, halfWidth: 0.56, edge: 1.5, top: 1.55 },
    { z: -0.76, halfWidth: 0.58, edge: 1.48, top: 1.62 },
    { z: -0.45, halfWidth: 0.61, edge: 1.46, top: 1.69 },
    { z: 0.1, halfWidth: 0.63, edge: 1.46, top: 1.73 },
    { z: 0.7, halfWidth: 0.63, edge: 1.46, top: 1.73 },
    { z: 1.05, halfWidth: 0.63, edge: 1.46, top: 1.69 },
    { z: 1.2, halfWidth: 0.62, edge: 1.46, top: 1.61 },
    { z: 1.27, halfWidth: 0.6, edge: 1.46, top: 1.5 }
  ];
  return loft(
    ribs.map(({ z, halfWidth, edge, top }) =>
      profile.map(([across, up]) => [across * halfWidth, edge + (top - edge) * up, z])
    )
  );
}

function createFront() {
  const cowl = wrap(
    [
      { y: 0.46, halfWidth: 0.3, sideZ: -0.72, endZ: -1.12 },
      { y: 0.52, halfWidth: 0.36, sideZ: -0.7, endZ: -1.2 },
      { y: 0.66, halfWidth: 0.45, sideZ: -0.68, endZ: -1.23 },
      { y: 0.82, halfWidth: 0.53, sideZ: -0.66, endZ: -1.18 },
      { y: 0.95, halfWidth: 0.57, sideZ: -0.64, endZ: -1.08 },
      { y: 1.0, halfWidth: 0.57, sideZ: -0.64, endZ: -1.02 }
    ],
    0.62
  );
  const dashboard = wrap(
    [
      { y: 0.985, halfWidth: 0.56, sideZ: -0.64, endZ: -1.01 },
      { y: 0.99, halfWidth: 0.01, sideZ: -0.64, endZ: -0.65 }
    ],
    0.62
  );
  const windscreen = wrap(
    [
      { y: 1.0, halfWidth: 0.55, sideZ: -0.68, endZ: -1.02 },
      { y: 1.53, halfWidth: 0.54, sideZ: -0.66, endZ: -0.82 }
    ],
    0.62
  );
  const legShield = box(1.02, 0.66, 0.04, 0, 0.62, -0.68);
  const windscreenSill = limb([-0.55, 1.0, -0.97], [0.55, 1.0, -0.97], 0.018);
  const wiper = limb([-0.18, 1.02, -1.04], [0.12, 1.3, -0.9], 0.008);
  const bumper = tube(
    [
      [-0.36, 0.5, -1.02],
      [-0.26, 0.48, -1.24],
      [0, 0.48, -1.29],
      [0.26, 0.48, -1.24],
      [0.36, 0.5, -1.02]
    ],
    0.016
  );

  return {
    paint: [cowl, legShield],
    trim: [
      dashboard,
      windscreenSill,
      wiper,
      ...SIDES.map((side) =>
        limb([side * 0.555, 1.0, -0.72], [side * 0.55, 1.5, -0.66], 0.022)
      )
    ],
    chrome: [bumper, disc(0.115, 0.06, 0, 0.74, -1.22)],
    headlight: [disc(0.095, 0.03, 0, 0.74, -1.25)],
    indicator: SIDES.map((side) => sphere(0.035, side * 0.36, 0.78, -1.13)),
    glass: [windscreen]
  };
}

function createMirrors() {
  return {
    trim: SIDES.flatMap((side) => [
      limb([side * 0.56, 1.02, -0.78], [side * 0.72, 1.14, -0.84], 0.01),
      box(0.13, 0.1, 0.025, side * 0.75, 1.17, -0.84)
    ]),
    chrome: SIDES.map((side) => box(0.11, 0.08, 0.006, side * 0.75, 1.17, -0.825))
  };
}

function createCabin() {
  const floor = box(1.22, 0.06, 1.95, 0, 0.31, 0.28);
  const handlebar = limb([-0.3, 1.0, -0.6], [0.3, 1.0, -0.6], 0.018);
  const steeringColumn = limb([0, 0.4, -0.85], [0, 1.0, -0.61], 0.03);
  const fareMeter = box(0.16, 0.13, 0.1, 0.36, 1.08, -0.74);
  const partitionRail = limb([-0.59, 0.98, 0.43], [0.59, 0.98, 0.43], 0.02);
  const driverSeatBase = box(0.4, 0.24, 0.26, 0, 0.45, -0.16);
  const passengerSeatBase = box(1.06, 0.22, 0.42, 0, 0.43, 0.74);

  return {
    paint: [
      floor,
      ...SIDES.map((side) => sidePanel(createPassengerPanelShape(), 0.03, side * PANEL_X))
    ],
    trim: [
      handlebar,
      steeringColumn,
      fareMeter,
      partitionRail,
      driverSeatBase,
      passengerSeatBase,
      ...SIDES.map((side) =>
        limb([side * 0.59, 0.84, 0.44], [side * 0.59, 1.5, 0.4], 0.018)
      )
    ],
    seat: [
      box(0.5, 0.12, 0.34, 0, 0.62, -0.16),
      box(1.08, 0.14, 0.5, 0, 0.6, 0.72),
      box(1.08, 0.5, 0.12, 0, 0.92, 1.02)
    ]
  };
}

function createHood() {
  const back = wrap(
    [
      { y: 0.83, halfWidth: SIDE_X, sideZ: 1.05, endZ: 1.28 },
      { y: 1.2, halfWidth: SIDE_X, sideZ: 1.05, endZ: 1.29 },
      { y: 1.46, halfWidth: SIDE_X, sideZ: 1.05, endZ: 1.28 },
      { y: 1.52, halfWidth: 0.61, sideZ: 1.05, endZ: 1.26 }
    ],
    0.45
  );
  const rearWindow = box(0.52, 0.2, 0.02, 0, 1.2, 1.285);
  const bodyStripes = SIDES.map((side) =>
    box(0.006, 0.03, 0.8, side * (SIDE_X + 0.009), 0.76, 0.82)
  );
  const edgePiping = SIDES.map((side) =>
    tube(
      [
        [side * 0.57, 1.5, -0.8],
        [side * 0.62, 1.46, -0.4],
        [side * 0.635, 1.46, 0.3],
        [side * 0.635, 1.46, 0.9]
      ],
      0.014
    )
  );

  return {
    hood: [
      createRoof(),
      back,
      ...bodyStripes,
      ...SIDES.map((side) => sidePanel(createHoodSideShape(), 0.02, side * PANEL_X))
    ],
    trim: [rearWindow, ...edgePiping]
  };
}

function createRear() {
  const engineCover = wrap(
    [
      { y: 0.34, halfWidth: 0.6, sideZ: 1.2, endZ: 1.25 },
      { y: 0.42, halfWidth: SIDE_X, sideZ: 1.2, endZ: 1.29 },
      { y: 0.78, halfWidth: SIDE_X, sideZ: 1.2, endZ: 1.3 },
      { y: 0.86, halfWidth: SIDE_X, sideZ: 1.2, endZ: 1.27 }
    ],
    0.45
  );
  const bumper = box(1.1, 0.07, 0.07, 0, 0.36, 1.29);
  const grilleSlats = [0.45, 0.495, 0.54, 0.585].map((y) =>
    box(0.5, 0.018, 0.02, 0, y, 1.3)
  );

  return {
    paint: [engineCover],
    trim: [bumper, ...grilleSlats],
    tailLight: SIDES.map((side) => box(0.09, 0.13, 0.03, side * 0.5, 0.68, 1.285)),
    indicator: SIDES.map((side) => box(0.09, 0.06, 0.03, side * 0.5, 0.57, 1.285))
  };
}

export function createBody(materials) {
  return mergeParts(materials, [
    createFront(),
    createMirrors(),
    createCabin(),
    createHood(),
    createRear()
  ]);
}
