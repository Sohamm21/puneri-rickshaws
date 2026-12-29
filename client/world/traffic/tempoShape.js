import { clamp, easeBetween } from '../../../shared/math.js';
import { createPictureAtlas, fitLamp } from '../street/carAtlas.js';
import { createCarSurface } from '../street/carSurface.js';

// The small one-tonne goods truck seen everywhere in Pune, in metres, nose towards -z. It copies no real model.

export const AXLES = [-1.25, 0.95];
export const WHEEL_RADIUS = 0.27;
// How far the middle of the wheels is from that of the truck.
export const WHEEL_X = 0.635;

// The cab. `outlines` are like those of carShapes.js.
export const CAB = {
  axles: [AXLES[0]],
  wheelRadius: WHEEL_RADIUS,
  sill: 0.27,
  archTop: 0.72,
  back: -0.52,
  belt: 1.0,
  glassTop: 1.63,
  // Outline of the side window as [z, y], from its front corner on.
  window: [
    [-1.4, 1.0],
    [-0.64, 1.0],
    [-0.64, 1.6],
    [-1.05, 1.6]
  ],
  bumperTop: 0.545,
  outlines: [
    [0.27, -1.8, -0.52, 0.7, 0.24, 0.04],
    [0.34, -1.87, -0.52, 0.728, 0.24, 0.04],
    [0.46, -1.895, -0.52, 0.735, 0.24, 0.04],
    [0.55, -1.895, -0.52, 0.737, 0.24, 0.04],
    [0.7, -1.87, -0.52, 0.737, 0.24, 0.04],
    [0.84, -1.815, -0.52, 0.737, 0.24, 0.04],
    [0.92, -1.745, -0.52, 0.734, 0.24, 0.04],
    [0.965, -1.665, -0.52, 0.73, 0.23, 0.04],
    [1.01, -1.58, -0.52, 0.725, 0.22, 0.04],
    [1.2, -1.45, -0.52, 0.71, 0.2, 0.04],
    [1.42, -1.295, -0.52, 0.688, 0.19, 0.04],
    [1.62, -1.15, -0.525, 0.662, 0.18, 0.05],
    [1.69, -1.08, -0.53, 0.645, 0.18, 0.06],
    [1.74, -0.99, -0.55, 0.61, 0.17, 0.08],
    [1.773, -0.86, -0.58, 0.52, 0.14, 0.08],
    [1.788, -0.76, -0.64, 0.3, 0.06, 0.06],
    [1.79, -0.72, -0.7, 0.01, 0.01, 0.01]
  ]
};
// The first outline that belongs to the roof.
export const ROOF_ROW = 13;

// The open back: its floor, the top and the ends of its walls, and half its width.
export const BED = {
  bottom: 0.62,
  floor: 0.66,
  top: 1.0,
  from: -0.46,
  to: 1.89,
  side: 0.735
};
// Where ribs stand on its sides, over the hinges that they drop down by.
export const BED_RIBS = [-0.43, 0.13, 0.715, 1.3, 1.86];
// The long folds pressed into its walls, by their height. Each is `width` high.
export const SWAGES = { heights: [0.79, 0.9], width: 0.05, depth: 0.009 };

// The head lamps, by metres round the corner of the cab and height, as in carFronts.js.
export const HEAD_LAMP = {
  radius: 0.03,
  outline: [
    [0.4, 0.605],
    [0.74, 0.6],
    [0.88, 0.625],
    [0.92, 0.7],
    [0.9, 0.785],
    [0.74, 0.8],
    [0.42, 0.785]
  ],
  bowls: [{ at: [0.555, 0.695], radius: 0.076 }],
  amber: [
    [0.72, 0.58],
    [0.95, 0.58],
    [0.95, 0.82],
    [0.72, 0.82]
  ]
};
// A tail lamp, by metres from the middle of the truck and height, as in carRears.js.
export const TAIL_LAMP = {
  radius: 0.012,
  outline: [
    [0.42, 0.475],
    [0.7, 0.475],
    [0.7, 0.585],
    [0.42, 0.585]
  ],
  brake: [
    [0.61, 0.46],
    [0.72, 0.46],
    [0.72, 0.6],
    [0.61, 0.6]
  ],
  amber: [
    [0.51, 0.46],
    [0.61, 0.46],
    [0.61, 0.6],
    [0.51, 0.6]
  ],
  clear: [
    [0.4, 0.46],
    [0.51, 0.46],
    [0.51, 0.6],
    [0.4, 0.6]
  ],
  rings: []
};
export const OPENINGS = [
  // The grille between the head lamps.
  {
    outline: [
      [-0.05, 0.635],
      [0.335, 0.635],
      [0.345, 0.765],
      [-0.05, 0.765]
    ],
    radius: 0.014,
    style: 'plain',
    frame: 'plastic',
    bars: 3
  },
  // The mouth in the bumper, below the number plate.
  {
    outline: [
      [-0.05, 0.325],
      [0.37, 0.325],
      [0.42, 0.395],
      [-0.05, 0.395]
    ],
    radius: 0.012,
    style: 'mesh'
  }
];
export const FRONT_PLATE_Y = 0.475;
export const REAR_PLATE_Y = 0.525;

// Metal of a painted wheel, and the width of the slice of it in the picture: half the way from one hole to the next.
export const RIM = { share: 0.63, holes: 8, radius: 0.17, slice: 0.058 };

// Where each part lies in the picture, as in carAtlas.js. `bed` is a wall of the open back as [z, y]. The load has
// pictures from 0 to 1 instead of in metres.
const unit = (columns, rows) => ({ columns, rows, from: [0, 0], scale: [columns, rows] });
const REGIONS = {
  bed: { left: 0, bottom: 0, columns: 960, rows: 160, from: [-0.47, 0.615], scale: 400 },
  wheel: {
    left: 963,
    bottom: 0,
    columns: 60,
    rows: 160,
    from: [-0.001, -0.002],
    scale: [1000, 920]
  },
  tailBoard: {
    left: 0,
    bottom: 162,
    columns: 740,
    rows: 196,
    from: [-0.755, 0.615],
    scale: 490
  },
  back: {
    left: 744,
    bottom: 162,
    columns: 156,
    rows: 238,
    from: [-0.02, 0.6],
    scale: 200,
    isSymmetric: true
  },
  roof: {
    left: 904,
    bottom: 162,
    columns: 118,
    rows: 100,
    from: [-1.17, -0.02],
    scale: 150,
    isSymmetricUp: true
  },
  tape: { left: 904, bottom: 266, ...unit(118, 40) },
  front: {
    left: 0,
    bottom: 362,
    columns: 286,
    rows: 562,
    from: [-0.02, 0.25],
    scale: 360,
    isSymmetric: true
  },
  side: {
    left: 290,
    bottom: 362,
    columns: 440,
    rows: 444,
    from: [-1.94, 0.25],
    scale: 300
  },
  plate0: { left: 734, bottom: 726, columns: 290, rows: 60 },
  plate1: { left: 734, bottom: 786, columns: 290, rows: 60 },
  plate2: { left: 734, bottom: 846, columns: 290, rows: 60 },
  tarpaulin: { left: 0, bottom: 926, ...unit(286, 254) },
  cartonSide: { left: 290, bottom: 809, ...unit(216, 184) },
  cartonTop: { left: 290, bottom: 995, ...unit(216, 184) },
  sack: { left: 510, bottom: 809, ...unit(220, 184) },
  crate: { left: 510, bottom: 995, ...unit(220, 184) },
  produce: { left: 734, bottom: 908, ...unit(144, 144) },
  planks: { left: 880, bottom: 908, ...unit(144, 144) }
};
for (const name of ['plate0', 'plate1', 'plate2']) {
  Object.assign(REGIONS[name], { from: [-145 / 575, -30 / 575], scale: 575 });
}
REGIONS.headLamp = fitLamp(
  { left: 734, bottom: 402, columns: 290, rows: 190 },
  HEAD_LAMP.outline
);
REGIONS.tailLamp = fitLamp(
  { left: 734, bottom: 594, columns: 290, rows: 130 },
  TAIL_LAMP.outline
);

// How far the bumper stands out, and how high the edge on top of it is.
const BUMPER = { depth: 0.024, edge: 0.012 };
// The fold round the cab below the windows, and the hollow in the doors below it.
const FOLD = { y: 0.83, reach: 0.09, depth: 0.011 };
const HOLLOW = { top: 0.74, bottom: 0.42, depth: 0.007 };

// Steps and folds of the cab, as metres outwards, like carRelief.js.
function createCabRelief() {
  const getBumper = (y) =>
    BUMPER.depth * clamp((CAB.bumperTop + BUMPER.edge - y) / BUMPER.edge, 0, 1);
  const getFold = (y) =>
    FOLD.depth * Math.max(0, 1 - Math.abs(y - FOLD.y) / FOLD.reach) ** 2;

  const getFront = (x, y) => getBumper(y) + getFold(y);

  function getSide(z, y) {
    const isDoor = easeBetween(-1.5, -1.3, z) * (1 - easeBetween(-0.7, -0.6, z));
    const share = clamp((y - HOLLOW.bottom) / (HOLLOW.top - HOLLOW.bottom), 0, 1);
    const hollow = HOLLOW.depth * Math.sin(share * Math.PI) * isDoor;
    // The bumper ends at the wheel arch.
    const bumper = getBumper(y) * (1 - easeBetween(-1.6, -1.57, z));
    return bumper + getFold(y) - hollow;
  }

  // At a column of carSurface.js, whose point is [x, y, z].
  function getAt(column, [x, y, z]) {
    const at = Math.abs(column);
    if (at < 0.7) return getFront(x, y);
    return at > 2 ? 0 : getSide(z, y);
  }

  return { getFront, getSide, getAt };
}

// Everything that the parts of the cab are built and painted by.
export const TEMPO = {
  surface: createCarSurface(CAB),
  relief: createCabRelief(),
  atlas: createPictureAtlas(REGIONS, { width: 1024, height: 1180 }),
  front: { openings: OPENINGS }
};
