import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { EYE, getFaceZ, getRowAt, getSkinPoint, getSkinTint } from './faceShape.js';
import { readTable, sculpt, tint } from './roundedShape.js';

const SIDES = [-1, 1];
const DEGREE = Math.PI / 180;

// Rows of points up the head, and columns from the middle of the face round to the back in
// degrees. They are close together where the features are.
const HEAD_GRID = {
  close: {
    rows: [
      1.4, 1.455, 1.493, 1.502, 1.51, 1.518, 1.527, 1.536, 1.543, 1.549, 1.5535, 1.5575,
      1.5615, 1.566, 1.572, 1.577, 1.582, 1.588, 1.596, 1.605, 1.6145, 1.6215, 1.629,
      1.637, 1.646, 1.66, 1.685, 1.708, 1.725, 1.736, 1.739
    ],
    columns: [0, 3, 7, 11, 15, 20, 25, 31, 39, 49, 61, 75, 90, 107, 128, 153, 180]
  },
  near: {
    rows: [
      1.4, 1.493, 1.502, 1.51, 1.525, 1.543, 1.5525, 1.5575, 1.563, 1.573, 1.581, 1.59,
      1.605, 1.6215, 1.638, 1.66, 1.69, 1.72, 1.739
    ],
    columns: [0, 5, 11, 18, 26, 37, 52, 72, 95, 135, 180]
  },
  far: {
    rows: [1.4, 1.493, 1.51, 1.555, 1.6215, 1.66, 1.71, 1.739],
    columns: [0, 40, 90, 135, 180]
  }
};

// How low the hair comes at [degrees from the middle of the face, height].
const HAIRLINES = {
  short: [
    [0, 1.693],
    [28, 1.699],
    [44, 1.69],
    [58, 1.662],
    [70, 1.618],
    [80, 1.605],
    [86, 1.637],
    [106, 1.637],
    [118, 1.59],
    [140, 1.545],
    [180, 1.533]
  ],
  // Combed back from a middle parting, over the tops of the ears.
  pulledBack: [
    [0, 1.699],
    [25, 1.69],
    [45, 1.672],
    [62, 1.645],
    [76, 1.628],
    [90, 1.625],
    [106, 1.617],
    [125, 1.575],
    [150, 1.54],
    [180, 1.532]
  ]
};

const getDetail = ({ isClose, isDetailed }) =>
  isClose ? 'close' : isDetailed ? 'near' : 'far';

// Angles all the way round, from the columns of one half in degrees.
export function goRound(columns) {
  const half = columns.map((degrees) => degrees * DEGREE);
  return [...half.slice(1, -1).map((angle) => -angle), ...half].sort((a, b) => a - b);
}

// Strip lying on the face between a lower and an upper edge, both given as heights at x.
function createStrip({ from, to, columns, lower, upper, lift = 0.0008, middle = 0 }) {
  const across = Array.from({ length: columns + 1 }, (_, i) =>
    lerp(from, to, i / columns)
  );
  const rowAt = (share, out) =>
    across.map((x) => {
      const y = lerp(lower(x), upper(x), share);
      return [x, y, getFaceZ(x, y) - out];
    });
  const rows = middle
    ? [rowAt(0, lift), rowAt(0.5, lift + middle), rowAt(1, lift)]
    : [rowAt(0, lift), rowAt(1, lift)];
  return sculpt(rows, { isClosed: false });
}

// Eyes half covered by their lids, so they look calm: a white, a dark iris cut off by the lids,
// the lid itself and the line of its lashes.
export function addEye({ add, isClose }, side) {
  const halfWidth = 0.0138;
  const iris = 0.0056;
  const ballZ = getFaceZ(side * EYE.x, EYE.y) - 0.0015;
  const columns = isClose ? 8 : 4;
  const share = (x) => (x - side * EYE.x) / halfWidth;
  const top = (x) => EYE.y + 0.0049 * Math.sqrt(Math.max(0, 1 - share(x) ** 2));
  const bottom = (x) => EYE.y - 0.0036 * Math.max(0, 1 - share(x) ** 2);
  // Rows of [height at x, how far it stands out from the middle of the eyeball].
  const patch = (width, count, edges) =>
    sculpt(
      edges.map(([getY, out]) =>
        Array.from({ length: count + 1 }, (_, i) => {
          const x = side * EYE.x + lerp(-width, width, i / count);
          return [x, getY(x), ballZ + 0.0042 * share(x) ** 2 - out];
        })
      ),
      { isClosed: false }
    );
  const round = (x) => Math.sqrt(Math.max(0, iris ** 2 - (x - side * EYE.x) ** 2));
  add(
    'eyeWhites',
    patch(halfWidth, columns, [
      [bottom, 0],
      [top, 0]
    ])
  );
  add(
    'eyes',
    patch(iris, isClose ? 6 : 3, [
      [(x) => Math.max(bottom(x), EYE.y - round(x)), 0.0005],
      [(x) => Math.min(top(x), EYE.y + round(x)), 0.0005]
    ])
  );
  const lashes = patch(halfWidth * 1.04, columns, [
    [(x) => top(x) - 0.0009, 0.0016],
    [(x) => top(x) + 0.0006, 0.0022]
  ]);
  add('eyes', lashes);
  const lid = patch(halfWidth * 1.08, columns, [
    [(x) => top(x) + 0.0002, 0.0018],
    [(x) => top(x) + 0.0028, 0.0022],
    [(x) => top(x) + 0.0062, -0.0012]
  ]);
  add(
    'skin',
    tint(lid, () => [0.74, 0.68, 0.66])
  );
  if (!isClose) return;
  const lowerLid = patch(halfWidth * 1.04, columns, [
    [(x) => bottom(x) - 0.0045, -0.001],
    [(x) => bottom(x) - 0.0014, 0.0014],
    [(x) => bottom(x) + 0.0002, 0.0012]
  ]);
  add(
    'skin',
    tint(lowerLid, () => [0.78, 0.7, 0.68])
  );
}

// Closed mouth: a fuller lower lip, an upper lip with a dip in the middle, and the dark line
// between them.
function addMouth({ add, isClose, isWoman }) {
  const halfWidth = 0.0235;
  const share = (x) => Math.abs(x) / halfWidth;
  const line = (x) => 1.5575 - 0.0012 * share(x) ** 2;
  const dip = (x) => 0.0014 * Math.exp(-((x / 0.004) ** 2));
  const columns = isClose ? 12 : 6;
  const lip = { from: -halfWidth, to: halfWidth, columns, lift: 0.0004 };
  const upper = createStrip({
    ...lip,
    lower: line,
    upper: (x) => line(x) + 0.0068 * (1 - share(x) ** 1.6) - dip(x) * (1 - share(x)),
    middle: 0.0014
  });
  const lower = createStrip({
    ...lip,
    lower: (x) => line(x) - 0.0085 * (1 - share(x) ** 2),
    upper: line,
    middle: 0.0022
  });
  const gap = createStrip({
    ...lip,
    lower: (x) => line(x) - 0.0006,
    upper: (x) => line(x) + 0.0006,
    lift: 0.0015
  });
  const colour = isWoman ? [0.92, 0.52, 0.52] : [0.8, 0.6, 0.6];
  add(
    'skin',
    tint(upper, () => colour.map((value) => value * 0.88))
  );
  add(
    'skin',
    tint(lower, () => colour)
  );
  add(
    'skin',
    tint(gap, () => [0.35, 0.26, 0.26])
  );
}

// Eyebrow that is thick near the nose and thins out towards the temple.
export function addBrow({ add, isClose, isWoman }, side) {
  const [inner, outer] = [0.013, 0.046];
  const along = (x) => (Math.abs(x) - inner) / (outer - inner);
  const lower = (x) => 1.6355 + 0.0042 * Math.sin(along(x) * 2.5);
  const thickness = isWoman ? 0.0034 : 0.0052;
  const brow = createStrip({
    from: Math.min(side * inner, side * outer),
    to: Math.max(side * inner, side * outer),
    columns: isClose ? 7 : 3,
    lower,
    upper: (x) => lower(x) + thickness * (1 - 0.75 * along(x) ** 2),
    lift: 0.0006,
    middle: 0.001
  });
  add('hair', brow);
}

// Ear with a rim round a darker hollow, turned a little outwards.
function addEar({ add, isClose }, side) {
  const [across, up] = isClose ? [10, 8] : [6, 5];
  const ear = new THREE.SphereGeometry(1, across, up);
  const { position } = ear.attributes;
  const hollows = [];
  for (let i = 0; i < position.count; i++) {
    const [out, y, z] = [position.getX(i) * side, position.getY(i), position.getZ(i)];
    const hollow = out > 0.4 ? 1 - Math.min(1, Math.hypot(y - 0.1, z) / 0.75) : 0;
    hollows.push(hollow);
    const narrow = y < 0 ? 1 + y * 0.45 : 1;
    position.setXYZ(
      i,
      side * (out - hollow * 0.9) * 0.0075,
      y * 0.029,
      z * 0.0165 * narrow
    );
  }
  ear.computeVertexNormals();
  let i = 0;
  tint(ear, () => {
    const shade = 1 - 0.5 * hollows[i++];
    return [shade * 1.02, shade * 0.93, shade * 0.9];
  });
  add(
    'skin',
    ear
      .rotateX(-0.12)
      .rotateY(side * 0.2)
      .translate(side * 0.0745, 1.604, 0.016)
  );
}

// Moustache as thick as `thickness` metres, parted under the nose.
function addMoustache({ add, isDetailed, isClose }, thickness = 0.0035) {
  if (!isDetailed) return;
  const halfWidth = 0.0275;
  const share = (x) => Math.abs(x) / halfWidth;
  const moustache = createStrip({
    from: -halfWidth,
    to: halfWidth,
    columns: isClose ? 12 : 6,
    lower: (x) => 1.5625 - 0.0065 * share(x) ** 2,
    upper: (x) => 1.5715 - 0.011 * share(x) ** 2,
    lift: 0.0008,
    middle: thickness
  });
  add('hair', moustache);
}

// Head and neck. `stubble` is how much of a beard shows, from 0 to 1.
export function addHead(shape) {
  const { add, isDetailed, isWoman, stubble = isWoman ? 0 : 0.35, hasMoustache } = shape;
  const { rows, columns } = HEAD_GRID[getDetail(shape)];
  const angles = goRound(columns);
  const skin = sculpt(
    rows.map((row) => angles.map((angle) => getSkinPoint(angle, row))),
    { getTint: (...point) => getSkinTint(point, stubble) }
  );
  if (isWoman) {
    // Slimmer neck and jaw.
    const { position } = skin.attributes;
    for (let i = 0; i < position.count; i++) {
      const slim = lerp(0.87, 1, THREE.MathUtils.smoothstep(position.getY(i), 1.5, 1.6));
      position.setX(i, position.getX(i) * slim);
      if (position.getY(i) < 1.5)
        position.setZ(i, 0.008 + (position.getZ(i) - 0.008) * slim);
    }
  }
  add('skin', skin);
  if (!isDetailed) return;
  for (const side of SIDES) {
    addEye(shape, side);
    addBrow(shape, side);
    addEar(shape, side);
  }
  addMouth(shape);
  if (hasMoustache) addMoustache(shape);
}

// Hair that grows out of the skin along a hairline and gets thicker towards the crown. Neighbouring
// strands differ a little in shade.
function addHairCap({ add, isDetailed, isClose }, { hairline, thickness, parting = 0 }) {
  const step = isClose ? 7.5 : isDetailed ? 15 : 45;
  const rowCount = isClose ? 9 : isDetailed ? 6 : 3;
  const angles = goRound(Array.from({ length: 180 / step + 1 }, (_, i) => i * step));
  const rows = Array.from({ length: rowCount + 1 }, (_, row) => {
    const rise = row / rowCount;
    return angles.map((angle, column) => {
      const degrees = Math.abs(angle / DEGREE);
      const ragged = isClose && column % 2 ? 0.003 : 0;
      const lowest = readTable(HAIRLINES[hairline], degrees)[1] + ragged;
      const height = lerp(lowest, 1.739, Math.sin((rise * Math.PI) / 2));
      const isParted = parting * Math.max(0, 1 - degrees / 14) * (1 - rise * 0.6);
      const waves = isDetailed ? 0.0018 * Math.sin(column * 2.4 + row * 0.9) : 0;
      const full = Math.sin((Math.min(1, rise * 2.2) * Math.PI) / 2);
      const lift = 0.0012 + full * (thickness - isParted + waves);
      return getSkinPoint(angle, getRowAt(angle, height), lift);
    });
  });
  // Closes the crown.
  rows.push(angles.map(() => [0, 1.7395 + thickness, 0.009]));
  add('hair', sculpt(rows));
}

function ellipsoid([halfWidth, halfHeight, halfDepth], x, y, z) {
  return new THREE.SphereGeometry(1, 9, 7)
    .scale(halfWidth, halfHeight, halfDepth)
    .translate(x, y, z);
}

// Thick plait down the back, from the height `top`.
export function addPlait({ add, isDetailed, rounded }, top) {
  const knots = isDetailed ? 9 : 2;
  const plait = Array.from({ length: knots * 2 + 1 }, (_, i) => {
    const down = 1 - i / (knots * 2);
    const width = lerp(0.026, 0.013, down ** 2) * (i % 2 ? 1.12 : 0.88);
    const z = down < 0.25 ? lerp(0.102, 0.128, down * 4) : 0.128;
    return [0, lerp(top, 1.15, down), z, width, width * 0.8];
  });
  add('hair', rounded(plait));
}

// Loose ponytail down the back, from the height `top`.
export function addPonytail({ add, rounded }, top) {
  const tail = [
    [0, 1.2, 0.13, 0.004, 0.004],
    [0, 1.25, 0.134, 0.02, 0.013],
    [0, 1.36, 0.136, 0.03, 0.021],
    [0, 1.45, 0.126, 0.024, 0.02],
    [0, top, 0.1, 0.014, 0.014]
  ];
  add('hair', rounded(tail));
}

export const HAIR = {
  short: (shape) => addHairCap(shape, { hairline: 'short', thickness: 0.011 }),
  // Pulled back into a thick plait.
  long(shape) {
    addHairCap(shape, { hairline: 'pulledBack', thickness: 0.011, parting: 0.006 });
    addPlait(shape, 1.6);
  },
  bun(shape) {
    const { add } = shape;
    addHairCap(shape, { hairline: 'pulledBack', thickness: 0.01, parting: 0.006 });
    add('hair', ellipsoid([0.04, 0.036, 0.03], 0, 1.6, 0.125));
    if (!shape.isDetailed) return;
    // A string of white flowers round the bun, and a bindi.
    add('white', new THREE.TorusGeometry(0.036, 0.0075, 5, 12).translate(0, 1.6, 0.125));
    const bindiZ = getFaceZ(0, 1.65);
    add('maroon', ellipsoid([0.0042, 0.0042, 0.0015], 0, 1.65, bindiZ));
  },
  // The white cap older Puneri men wear, folded flat along the top.
  topi(shape) {
    const { add, rounded } = shape;
    addHairCap(shape, { hairline: 'short', thickness: 0.007 });
    add(
      'white',
      rounded(
        [
          [0, 1.676, 0.008, 0.084, 0.108],
          [0, 1.7, 0.009, 0.08, 0.108],
          [0, 1.752, 0.012, 0.042, 0.1],
          [0, 1.757, 0.012, 0.03, 0.096],
          [0, 1.745, 0.012, 0.004, 0.088]
        ],
        14
      )
    );
  }
};
