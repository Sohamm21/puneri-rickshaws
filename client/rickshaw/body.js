import { EXHAUST, RICKSHAW } from '../../shared/config.js';
import { lerp } from '../../shared/math.js';
import {
  arch,
  box,
  cushion,
  curvedPanel,
  disc,
  limb,
  loft,
  mergeParts,
  quarterCircle,
  roundedEnd,
  sphere,
  tube,
  wrap
} from '../geometry.js';

// All sizes are in metres. x is right, y is up and -z is the front.
const SIDE_X = 0.62;
const SIDES = [-1, 1];

// The passenger doorway is the gap between the partition behind the driver and the side panel.
const PARTITION_Z = 0.06;
const SIDE_PANEL_FRONT_Z = 0.6;
const ROOF = { front: -0.86, back: 1.285, edgeY: 1.47, crownY: 1.73, cornerRadius: 0.2 };

// Lower side beside the passenger seat: rounded nose, wheel arch and edges that roll inwards.
function createPassengerPanel(side) {
  const front = SIDE_PANEL_FRONT_Z;
  const back = 1.16;
  const floorY = 0.3;
  const topY = 0.84;
  const noseY = 0.46;
  const archRadius = 0.26;
  const edgeRadius = 0.06;
  const bulge = 0.018;
  const rearWheelZ = RICKSHAW.wheelbase / 2;

  function bottomAt(z) {
    const nose = lerp(noseY, floorY, quarterCircle(z - front, 0.1));
    const archHeight = Math.sqrt(Math.max(0, archRadius ** 2 - (z - rearWheelZ) ** 2));
    return Math.max(nose, archHeight > 0 ? RICKSHAW.wheelRadius + archHeight : 0);
  }

  return curvedPanel(
    (along, up) => {
      const z = lerp(front, back, along);
      const bottom = bottomAt(z);
      const top = lerp(noseY, topY, quarterCircle(z - front, 0.24));
      const y = lerp(bottom, top, up);
      const edgeDistance = Math.min(y - bottom, top - y, z - front);
      const inset = edgeRadius * (1 - quarterCircle(edgeDistance, edgeRadius));
      return { x: side * (SIDE_X - inset + bulge * Math.sin(up * Math.PI)), y, z };
    },
    48,
    14
  );
}

// Yellow canvas behind the passenger door, with a curved opening and a rolled front edge.
function createHoodSide(side) {
  const edgeRadius = 0.07;
  return curvedPanel(
    (along, up) => {
      const openingZ = 0.42 + 0.36 * Math.sqrt(1 - up ** 2);
      const z = lerp(openingZ, 1.1, along);
      const inset = edgeRadius * (1 - quarterCircle(z - openingZ, edgeRadius));
      return { x: side * (SIDE_X - inset), y: lerp(0.8, 1.52, up), z };
    },
    16,
    14
  );
}

// Half the roof's width at a point along its length, narrowing round the four corners.
function roofHalfWidthAt(z) {
  const fullWidth = lerp(0.6, 0.63, quarterCircle(z - ROOF.front, 0.8));
  const endDistance = Math.min(z - ROOF.front, ROOF.back - z);
  return (
    fullWidth - ROOF.cornerRadius * (1 - quarterCircle(endDistance, ROOF.cornerRadius))
  );
}

function createRoof() {
  const ribCount = 32;
  const endCurve = 0.4;
  const profile = arch(0.5);
  return loft(
    Array.from({ length: ribCount + 1 }, (_, i) => {
      const along = (1 - Math.cos((i / ribCount) * Math.PI)) / 2;
      const z = lerp(ROOF.front, ROOF.back, along);
      const halfWidth = roofHalfWidthAt(z);
      const endDistance = Math.min(z - ROOF.front, ROOF.back - z);
      const sag = 0.05 * (2 * along - 1) ** 2;
      const height =
        (ROOF.crownY - sag - ROOF.edgeY) * quarterCircle(endDistance, endCurve);
      return profile.map(([across, up]) => [
        across * halfWidth,
        ROOF.edgeY + height * up,
        z
      ]);
    })
  );
}

function createRoofPiping(side) {
  const positions = [-0.84, -0.8, -0.74, -0.66, -0.4, 0, 0.4, 0.8];
  return tube(
    positions.map((z) => [side * roofHalfWidthAt(z), ROOF.edgeY, z]),
    0.014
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

// Rounded edge running along the floor and up the front of the driver's doorway.
function createSill(side) {
  return tube(
    [
      [side * 0.58, 0.31, 0.74],
      [side * 0.59, 0.31, 0.3],
      [side * 0.58, 0.31, -0.45],
      [side * 0.55, 0.36, -0.64],
      [side * 0.53, 0.55, -0.68],
      [side * 0.56, 0.98, -0.66]
    ],
    0.035
  );
}

function createCabin() {
  const floor = box(1.18, 0.05, 1.38, 0, 0.31, 0.04);
  const handlebar = limb([-0.3, 1.0, -0.6], [0.3, 1.0, -0.6], 0.018);
  const steeringColumn = limb([0, 0.4, -0.85], [0, 1.0, -0.61], 0.03);
  const fareMeter = box(0.16, 0.13, 0.1, 0.36, 1.08, -0.74);
  const partitionRails = [0.7, 0.98].map((y) =>
    limb([-0.59, y, PARTITION_Z], [0.59, y, PARTITION_Z], 0.018)
  );
  const driverSeatBase = box(0.4, 0.24, 0.26, 0, 0.45, -0.16);
  const passengerSeatBase = box(0.94, 0.22, 0.38, 0, 0.43, 0.87);

  return {
    paint: [floor, ...SIDES.map(createPassengerPanel), ...SIDES.map(createSill)],
    trim: [
      handlebar,
      steeringColumn,
      fareMeter,
      ...partitionRails,
      driverSeatBase,
      passengerSeatBase,
      ...SIDES.map((side) =>
        limb([side * 0.59, 0.33, PARTITION_Z], [side * 0.59, 1.5, PARTITION_Z], 0.02)
      )
    ],
    seat: [
      cushion(0.5, 0.12, 0.34, 0, 0.62, -0.16),
      cushion(1.08, 0.14, 0.46, 0, 0.6, 0.86),
      cushion(1.08, 0.5, 0.12, 0, 0.92, 1.12)
    ]
  };
}

function createHood() {
  const back = roundedEnd([
    { y: 0.8, halfWidth: SIDE_X, sideZ: 1.08, endZ: 1.27 },
    { y: 1.2, halfWidth: SIDE_X, sideZ: 1.08, endZ: 1.28 },
    { y: 1.5, halfWidth: SIDE_X, sideZ: 1.08, endZ: 1.28 }
  ]);
  const rearWindow = box(0.52, 0.2, 0.02, 0, 1.2, 1.285);
  const bodyStripes = SIDES.map((side) =>
    limb([side * 0.622, 0.75, 0.82], [side * 0.622, 0.75, 1.13], 0.014)
  );

  return {
    hood: [createRoof(), back, ...bodyStripes, ...SIDES.map(createHoodSide)],
    trim: [rearWindow, ...SIDES.map(createRoofPiping)]
  };
}

function createRear() {
  const engineCover = roundedEnd([
    { y: 0.3, halfWidth: 0.56, sideZ: 1.15, endZ: 1.23 },
    { y: 0.33, halfWidth: 0.6, sideZ: 1.15, endZ: 1.27 },
    { y: 0.38, halfWidth: SIDE_X, sideZ: 1.15, endZ: 1.29 },
    { y: 0.57, halfWidth: 0.638, sideZ: 1.14, endZ: 1.3 },
    { y: 0.78, halfWidth: SIDE_X, sideZ: 1.14, endZ: 1.3 },
    { y: 0.82, halfWidth: 0.6, sideZ: 1.14, endZ: 1.28 },
    { y: 0.84, halfWidth: 0.56, sideZ: 1.14, endZ: 1.24 }
  ]);
  const bumper = limb([-0.46, 0.36, 1.29], [0.46, 0.36, 1.29], 0.035);
  // Bent out below the bumper. Smoke comes from its end.
  const { across, height, back } = EXHAUST.pipe;
  const exhaustPipe = tube(
    [
      [across, 0.33, 1.05],
      [across, height + 0.02, 1.2],
      [across, height, back]
    ],
    0.028
  );
  const grilleSlats = [0.45, 0.495, 0.54, 0.585].map((y) =>
    box(0.5, 0.018, 0.02, 0, y, 1.3)
  );

  return {
    paint: [engineCover],
    trim: [bumper, exhaustPipe, ...grilleSlats],
    tailLight: SIDES.map((side) => box(0.09, 0.13, 0.03, side * 0.44, 0.68, 1.295)),
    indicator: SIDES.map((side) => box(0.09, 0.06, 0.03, side * 0.44, 0.57, 1.295))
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
