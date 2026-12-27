import { lerp } from '../../../shared/math.js';
import { box } from '../../geometry.js';
import { getSkinPoint, getSkinTint, getWrappedPoint } from '../street/faceShape.js';
import { addBrow, addEye, goRound } from '../street/personHead.js';
import { readTable, sculpt, sculptAlong } from '../street/roundedShape.js';

const SIDES = [-1, 1];
const DEGREE = Math.PI / 180;
const CROWN = 1.739;

// A cotton scarf is wound round the head in two layers, with a slit for the eyes between them. The
// edges are heights at [degrees from the middle of the face, height]. The lower layer lies on top
// and goes up slanting at the back, further on one side than on the other.
const HOOD_EDGE = [
  [0, 1.651],
  [30, 1.649],
  [52, 1.639],
  [68, 1.617],
  [90, 1.6],
  [180, 1.58]
];
const VEIL_EDGE = [
  [-180, 1.692],
  [-140, 1.655],
  [-105, 1.632],
  [-70, 1.623],
  [-48, 1.604],
  [-20, 1.598],
  [0, 1.601],
  [20, 1.598],
  [48, 1.604],
  [70, 1.625],
  [105, 1.665],
  [140, 1.69],
  [180, 1.692]
];
// Round the neck: [height, half width, how far the front and the back are from the middle]. The
// lowest row is inside the clothes.
const NECK_WRAP = [
  [1.415, 0.094, -0.07, 0.082],
  [1.432, 0.097, -0.088, 0.096],
  [1.46, 0.077, -0.082, 0.096],
  [1.49, 0.067, -0.08, 0.09]
];
const CHIN = 1.518;

const DETAILS = {
  near: {
    columns: [0, 8, 18, 30, 45, 60, 75, 92, 112, 135, 158, 180],
    neck: NECK_WRAP,
    veil: [0, 0.25, 0.5, 0.75, 1],
    hood: [0, 0.22, 0.43, 0.63, 0.81, 0.93],
    skin: {
      rows: [1.585, 1.605, 1.6215, 1.638, 1.665],
      columns: [0, 8, 18, 31, 48, 72]
    }
  },
  far: {
    columns: [0, 35, 70, 105, 140, 180],
    neck: [NECK_WRAP[1], NECK_WRAP[3]],
    veil: [0.3, 1],
    hood: [0, 0.5, 0.88],
    skin: { rows: [1.585, 1.665], columns: [0, 35, 72] }
  }
};

// From 0 in front to 1 at the back.
const getBackShare = (angle) => (1 - Math.cos(angle)) / 2;

// How far each layer is from the skin. There is hair under it at the back and on top.
const getVeilLift = (angle) => lerp(0.007, 0.021, getBackShare(angle) ** 0.8);
const getHoodLift = (angle, height) =>
  lerp(0.0055, 0.015, Math.max(getBackShare(angle), (height - 1.655) / 0.05, 0) ** 0.9);

// The layer over the nose, mouth, neck and the back of the head.
export function getVeilPoint(angle, share, lift = getVeilLift(angle)) {
  const edge = readTable(VEIL_EDGE, angle / DEGREE)[1];
  return getWrappedPoint(angle, lerp(CHIN, edge, share), lift);
}

// The layer over the forehead and hair, below the other one at the sides and the back.
export function getHoodPoint(angle, share, inside = 0) {
  const edge = readTable(HOOD_EDGE, Math.abs(angle / DEGREE))[1];
  const height = lerp(edge, CROWN, share);
  return getWrappedPoint(
    angle,
    height,
    Math.min(getHoodLift(angle, height), 0.015) - inside
  );
}

// One point of the folds round the neck.
function getNeckPoint(angle, [y, halfWidth, front, back], row) {
  const gather = row > 0 ? 0.0035 * Math.sin(angle * 5 + row * 2.1) : 0;
  const facing = Math.cos(angle);
  const depth = facing > 0 ? -front : back;
  return [
    Math.sin(angle) * (halfWidth + gather),
    y + 0.012 * Math.sin(angle + row),
    -facing * (depth + gather)
  ];
}

// The part of the face that shows through the slit, or all that can be seen of it past sunglasses.
function addEyes(shape, { rows, columns }) {
  const { add, isDetailed, hasSunglasses } = shape;
  const angles = [
    ...columns.slice(1).reverse(),
    ...columns.map((degrees) => -degrees)
  ].map((degrees) => -degrees * DEGREE);
  const skin = rows.map((row) => angles.map((angle) => getSkinPoint(angle, row)));
  add(
    'skin',
    sculpt(skin, { isClosed: false, getTint: (...point) => getSkinTint(point) })
  );
  if (hasSunglasses || !isDetailed) return;
  for (const side of SIDES) {
    addEye(shape, side);
    addBrow(shape, side);
  }
}

// Large curved sunglasses worn over the scarf.
function addSunglasses({ add, isDetailed }) {
  const getZ = (x) => -0.11 + 8.5 * x ** 2;
  const levels = isDetailed ? [-0.98, -0.7, 0, 0.7, 0.98] : [-0.8, 0.8];
  const steps = isDetailed ? 4 : 1;
  for (const side of SIDES) {
    const rows = levels.map((level) => {
      const half = 0.0295 * (1 - Math.abs(level) ** 3) ** (1 / 3);
      return Array.from({ length: steps + 1 }, (_, i) => {
        const x = side * 0.0335 + lerp(-half, half, i / steps);
        return [x, 1.6245 + level * 0.0225, getZ(x) + level * 0.002];
      });
    });
    add('lenses', sculpt(rows, { isClosed: false }));
    if (!isDetailed) continue;
    const arm = [
      [side * 0.061, 1.632, getZ(0.061), 0.003],
      [side * 0.084, 1.63, -0.02, 0.003]
    ];
    add('lenses', sculptAlong(arm, { sides: 3, across: [0, 1, 0] }));
  }
  if (isDetailed) add('lenses', box(0.014, 0.005, 0.004, 0, 1.633, -0.1105));
}

// Tied at the back of the neck, with two short loose ends.
function addKnot({ add, isDetailed }, colour) {
  const sides = isDetailed ? 6 : 3;
  const ends = [
    [-1, 1.36],
    [1, 1.325]
  ];
  for (const [side, bottom] of isDetailed ? ends : ends.slice(1)) {
    const end = [
      [side * 0.004, 1.497, 0.106, 0.009],
      [side * 0.026, 1.455, 0.137, 0.019],
      [side * 0.048, lerp(1.455, bottom, 0.6), 0.155, 0.027],
      [side * 0.056, bottom, 0.16, 0.029],
      [side * 0.056, bottom + 0.004, 0.16, 0.002]
    ];
    const path = isDetailed ? end : [end[0], end[3]];
    add(colour, sculptAlong(path, { sides, flatness: 0.28 }));
  }
  if (!isDetailed) return;
  const knot = [
    [-0.031, 1.503, 0.092, 0.006],
    [-0.017, 1.5, 0.107, 0.016],
    [0.004, 1.498, 0.112, 0.0185],
    [0.022, 1.501, 0.105, 0.015],
    [0.033, 1.504, 0.092, 0.006]
  ];
  add(colour, sculptAlong(knot, { sides, across: [0, 1, 0] }));
}

// Scarf over the hair, mouth, nose and neck, against Pune's dust and sun. `colour` is the name of
// its print in personMesh.js.
export function addScarf(shape, colour) {
  const { add, isDetailed, hasSunglasses } = shape;
  const detail = DETAILS[isDetailed ? 'near' : 'far'];
  const angles = goRound(detail.columns);
  const veil = [
    ...detail.neck.map((row, i) => angles.map((angle) => getNeckPoint(angle, row, i))),
    ...detail.veil.map((share) => angles.map((angle) => getVeilPoint(angle, share)))
  ];
  const hood = detail.hood.map((share) =>
    angles.map((angle) => getHoodPoint(angle, share))
  );
  if (isDetailed) {
    // Edges are turned in, so nobody sees that the cloth has no thickness.
    veil.push(
      angles.map((angle) => getVeilPoint(angle, 0.97, getVeilLift(angle) - 0.005))
    );
    hood.unshift(angles.map((angle) => getHoodPoint(angle, 0.03, 0.005)));
  }
  hood.push(angles.map(() => [0, CROWN + 0.0095, 0.009]));
  add(colour, sculpt(veil));
  add(colour, sculpt(hood));
  addKnot(shape, colour);
  addEyes(shape, detail.skin);
  if (hasSunglasses) addSunglasses(shape);
}
