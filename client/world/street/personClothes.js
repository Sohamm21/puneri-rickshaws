import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import {
  createPatch,
  dipNeckline,
  getTorsoPoint,
  getTorsoRows,
  getTorsoTint,
  getTorsoZ,
  JOINTS
} from './bodyShape.js';
import { addKurtiPanels } from './kurti.js';
import { still } from './personMesh.js';
import { sculpt } from './roundedShape.js';
import { HANGS_LOOSE } from './walkCycle.js';

const SIDES = [-1, 1];
// Cloth needs enough sides to go round the legs without cutting through them.
const MIN_CLOTH_SIDES = 9;
const HIP_Y = JOINTS.hip.y;
const NECK_Y = 1.47;
const NECK_DIP = 0.035;

const getSideCount = ({ isClose, isDetailed }) =>
  isClose ? 24 : isDetailed ? 16 : MIN_CLOTH_SIDES;

// Rings of loose cloth from [height, half width, half depth] rows, starting at the left as the
// rows of the chest do.
function createSkirtRows(rows, sides) {
  return rows.map(([y, halfWidth, halfDepth]) =>
    Array.from({ length: sides }, (_, i) => {
      const angle = -Math.PI + (i / sides) * Math.PI * 2;
      return [Math.sin(angle) * halfWidth, y, -Math.cos(angle) * halfDepth];
    })
  );
}

// Folded collar with two points, open at the throat.
function createCollar(kind) {
  const steps = 12;
  const opening = 0.24;
  const rowAt = (getHeight, lift) =>
    Array.from({ length: steps * 2 + 1 }, (_, i) => {
      // From the right point round the back of the neck to the left one.
      const around = (i / steps - 1) * (Math.PI - opening);
      const height = getHeight(Math.abs(i / steps - 1));
      const [x, , z] = getTorsoPoint(kind, Math.PI + around, height, lift);
      return [x, height, z];
    });
  return sculpt(
    [
      rowAt((toFront) => lerp(1.45, 1.4, toFront ** 6), 0.007),
      rowAt((toFront) => lerp(1.488, 1.456, toFront ** 2), 0.005),
      rowAt((toFront) => lerp(1.478, 1.446, toFront ** 2), -0.003)
    ],
    {
      isClosed: false,
      getTint: (x, y) => (y < 1.46 && Math.abs(x) < 0.05 ? [0.9, 0.9, 0.9] : [1, 1, 1])
    }
  );
}

// The bare throat in the opening of a shirt.
function createThroat(kind, bottom, halfWidth) {
  const rowAt = (share) => {
    const y = lerp(bottom, NECK_Y - 0.004, share);
    const half = halfWidth * share + 0.0006;
    return [-half, 0, half].map((x) => [x, y, getTorsoZ(kind, x, y) - 0.0035]);
  };
  return sculpt([0, 0.33, 0.66, 1].map(rowAt), {
    isClosed: false,
    getTint: () => [0.86, 0.8, 0.78]
  });
}

// Ribbed edge of a round neck.
function createNeckline(kind) {
  const rowAt = (y, lift) =>
    Array.from({ length: 16 }, (_, i) =>
      dipNeckline(getTorsoPoint(kind, (i / 16) * Math.PI * 2, y, lift), NECK_DIP)
    );
  return sculpt([
    rowAt(1.455, 0.001),
    rowAt(1.462, 0.004),
    rowAt(1.473, 0.003),
    rowAt(1.474, -0.004)
  ]);
}

// Button strip down the front with its buttons.
function addPlacket({ add, isClose }, colour, kind, bottom) {
  add(
    colour,
    createPatch(kind, {
      left: -0.015,
      right: 0.015,
      bottom,
      top: 1.4,
      lift: 0.0025,
      steps: 1
    })
  );
  if (!isClose) return;
  for (let y = 1.375; y > bottom; y -= 0.085) {
    const button = new THREE.SphereGeometry(1, 7, 4).scale(0.0055, 0.0055, 0.002);
    add('buttons', button.translate(0, y, getTorsoZ(kind, 0, y) - 0.0055));
  }
}

// Shirts and kurtas are the same garment, cut at a different height.
export function addTop(shape, { colour, hemY, drape, hasCollar, hasPocket }) {
  const { add, isDetailed, hasSlits } = shape;
  const flare = (HIP_Y - hemY) * 0.1;
  const halfDepth = 0.132 + flare;
  const [halfWidth, hipDepth] = shape.isWoman ? [0.176, 0.126] : [0.171, 0.129];
  const skirt = [
    [hemY, halfWidth + flare, halfDepth],
    [lerp(hemY, HIP_Y, 0.5), halfWidth + flare * 0.5, lerp(halfDepth, hipDepth, 0.5)]
  ];
  // The hem is turned in, so nobody sees a paper-thin edge.
  if (isDetailed) skirt.unshift([hemY + 0.012, skirt[0][1] * 0.9, halfDepth * 0.88]);
  if (hasSlits) addKurtiPanels(shape, colour, drape(halfDepth));
  const sides = getSideCount(shape);
  add(
    colour,
    sculpt(
      [
        ...(hasSlits ? [] : createSkirtRows(skirt, sides)),
        ...getTorsoRows(shape, sides, isDetailed, hasCollar ? 0 : NECK_DIP)
      ],
      {
        getTint: getTorsoTint
      }
    ),
    hasSlits ? still : drape(halfDepth)
  );
  if (!isDetailed) return;
  if (!hasCollar) {
    if (!shape.isNeckCovered) add(colour, createNeckline(shape));
    return;
  }
  add('skin', createThroat(shape, 1.392, 0.03));
  add(colour, createCollar(shape));
  addPlacket(shape, colour, shape, hemY < 0.7 ? 1.15 : HIP_Y + 0.01);
  if (!hasPocket) return;
  // On the left of the chest, with a pen and a fold along its top.
  const pocket = { left: -0.122, right: -0.042, bottom: 1.2, top: 1.3 };
  add(colour, createPatch(shape, { ...pocket, lift: 0.004 }));
  add(colour, createPatch(shape, { ...pocket, bottom: 1.286, lift: 0.0062 }));
  if (shape.isClose) {
    const pen = { left: -0.112, right: -0.106, bottom: 1.262, top: 1.315, steps: 1 };
    add('buttons', createPatch(shape, { ...pen, lift: 0.008 }));
  }
}

// A strip of cloth along [x, y, z] points, folded lengthwise so that it is not a flat ribbon.
function createDrapedStrip(path, folds) {
  const rows = path.map(([x, y, z, half, outward]) =>
    Array.from({ length: folds + 1 }, (_, i) => {
      const share = i / folds;
      const out = (i % 2 ? 0.007 : 0) + 0.003;
      return [x + lerp(-half, half, share), y, z + outward * out];
    })
  );
  return sculpt(rows, {
    isClosed: false,
    getTint: () => [1, 1, 1]
  });
}

// Adds rows between those of a skirt, so that it bends in a curve where somebody sits on it.
function refineSkirt(rows) {
  return rows.flatMap((row, i) => {
    const next = rows[i + 1];
    return next ? [row, row.map((value, j) => lerp(value, next[j], 0.5))] : [row];
  });
}

// Saree with a blouse, and its loose end across the chest, over the left shoulder and down the
// back.
export function addSaree(shape, { colour, blouseColour, drape, hemDepth }) {
  const { add, isDetailed } = shape;
  const sides = getSideCount(shape);
  const skirt = [
    [0.04, 0.178, hemDepth],
    [0.45, 0.17, 0.155],
    [0.75, 0.176, 0.138],
    [HIP_Y, 0.178, 0.134],
    [1.06, 0.147, 0.112]
  ];
  // Pleats in front, which open towards the hem.
  const skirtRows = isDetailed ? refineSkirt(skirt) : skirt;
  const rows = createSkirtRows(skirtRows, sides).map((row, r) =>
    row.map(([x, y, z], i) => {
      const isPleated = isDetailed && z < 0 && Math.abs(x) < 0.1;
      return [x, y, isPleated && i % 2 ? z + 0.022 * (1 - r / skirtRows.length) : z];
    })
  );
  const swaying = drape(hemDepth);
  add(colour, sculpt(rows, { getTint: (x, y) => getTorsoTint(x, y) }), swaying);
  add(
    blouseColour,
    // Its lowest row would come out of the skirt of somebody who sits.
    sculpt(getTorsoRows(shape, sides, isDetailed, NECK_DIP).slice(isDetailed ? 1 : 0), {
      getTint: getTorsoTint
    })
  );
  const front = [
    [0.085, 1.03, 0.07],
    [0.045, 1.12, 0.085],
    [0.0, 1.22, 0.085],
    [-0.05, 1.32, 0.075],
    [-0.085, 1.39, 0.052],
    [-0.1, 1.42, 0.042]
  ].map(([x, y, half]) => [x, y, getTorsoZ(shape, x * 0.6, y) - 0.012, half, -1]);
  const back = [
    [-0.1, 1.42, 0.045],
    [-0.09, 1.36, 0.06],
    [-0.08, 1.2, 0.08],
    [-0.075, 1.05, 0.085]
  ].map(([x, y, half]) => [x, y, getTorsoZ(shape, x * 0.6, y, true) + 0.012, half, 1]);
  const path = [
    ...front,
    [-0.103, 1.462, -0.012, 0.042, 0],
    [-0.103, 1.462, 0.025, 0.042, 0],
    ...back,
    [-0.075, HIP_Y, 0.152, 0.09, 1],
    [-0.075, 0.6, 0.185, 0.095, 1]
  ];
  // It hangs from the shoulder, also when the legs under it are bent.
  const hanging = (x, y, z) => {
    const { limb, push } = swaying(x, y, z);
    return { limb: [limb[0], limb[1], HANGS_LOOSE, limb[3]], push };
  };
  add(colour, createDrapedStrip(path, isDetailed ? 6 : 1), hanging);
}

// Stole that lies round the front of the neck with both ends hanging down the back.
export function addDupatta(shape, colour) {
  if (!shape.isDetailed) return;
  const lift = 0.012;
  for (const side of SIDES) {
    const path = [
      [0.0, 1.31, -0.012],
      [0.025, 1.34, -0.014],
      [0.05, 1.37, -0.018],
      [0.072, 1.4, -0.022],
      [0.088, 1.425, -0.022]
    ].map(([x, y, out]) => [
      side * x,
      y,
      getTorsoZ(shape, x, y) + out + 0.004,
      0.034,
      -1
    ]);
    path.push(
      [side * 0.095, 1.452, 0.0, 0.032, 0],
      [side * 0.095, 1.45, 0.035, 0.032, 0]
    );
    for (const y of [1.38, 1.25, 1.1, 0.95]) {
      path.push([side * 0.085, y, getTorsoZ(shape, 0.05, y, true) + lift, 0.036, 1]);
    }
    shape.add(colour, createDrapedStrip(path, 4));
  }
}

// Student's backpack with a front pocket and padded straps.
export function addBackpack(shape) {
  const { add, rounded, isDetailed } = shape;
  add(
    'bag',
    rounded(
      [
        [0, 0.99, 0.17, 0.1, 0.045],
        [0, 1.0, 0.178, 0.135, 0.07],
        [0, 1.15, 0.186, 0.145, 0.082],
        [0, 1.32, 0.178, 0.138, 0.07],
        [0, 1.41, 0.158, 0.105, 0.045],
        [0, 1.43, 0.15, 0.05, 0.02]
      ],
      12
    )
  );
  if (isDetailed) {
    add(
      'bag',
      rounded(
        [
          [0, 1.02, 0.225, 0.09, 0.03],
          [0, 1.04, 0.232, 0.105, 0.042],
          [0, 1.17, 0.234, 0.105, 0.042],
          [0, 1.195, 0.226, 0.09, 0.025]
        ],
        10
      )
    );
  }
  for (const side of SIDES) {
    const x = side * 0.092;
    const front = [1.1, 1.2, 1.3, 1.37, 1.41].map((y) => [
      x,
      y,
      getTorsoZ(shape, 0.075, y) - 0.007,
      0.02,
      -1
    ]);
    const path = [...front, [x, 1.452, 0, 0.02, 0], [x, 1.445, 0.045, 0.02, 0]];
    path.push([x, 1.38, 0.125, 0.02, 1]);
    add('bag', createDrapedStrip(path, 2));
  }
}
