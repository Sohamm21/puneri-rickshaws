import { clamp, lerp } from '../../../shared/math.js';
import { readTable, sculpt, sculptAlong } from '../street/roundedShape.js';

const DEGREE = Math.PI / 180;
const SIDES = [-1, 1];
// Half the size of the shell round the head of somebody who stands, seen from above, and where its
// middle is.
const HALF_WIDTH = 0.119;
const HALF_LENGTH = 0.136;
const MIDDLE_Z = 0.008;
// Above 2, so the sides are flatter than those of an egg.
const SQUARENESS = 2.25;
const CROWN = 1.779;
const BOTTOM = 1.508;
// [height, share of the full width there].
const PROFILE = [
  [1.5, 0.84],
  [1.53, 0.92],
  [1.565, 0.975],
  [1.61, 1],
  [1.645, 0.995],
  [1.675, 0.96],
  [1.705, 0.885],
  [1.73, 0.775],
  [1.75, 0.635],
  [1.765, 0.46],
  [1.775, 0.25],
  [CROWN, 0]
];
// Lower edge of a helmet with an open face, at [degrees from the middle of the face, height]. It
// covers the ears.
const OPEN_EDGE = [
  [0, 1.676],
  [32, 1.675],
  [50, 1.662],
  [62, 1.63],
  [72, 1.585],
  [84, 1.545],
  [100, 1.522],
  [180, 1.512]
];
const DETAILS = {
  near: { columns: 24, rows: 7, patch: 8 },
  far: { columns: 12, rows: 4, patch: 4 }
};

// A point of the shell, `lift` metres outside it. The angle goes round from the middle of the face.
function getShellPoint(angle, height, lift = 0) {
  const share = readTable(PROFILE, height)[1];
  const side = Math.sin(angle);
  const front = Math.cos(angle);
  const reach =
    (Math.abs(side) ** SQUARENESS + Math.abs(front) ** SQUARENESS) ** (-1 / SQUARENESS);
  // The chin guard stands out in front of the mouth.
  const chin = 0.014 * Math.max(front, 0) ** 3 * clamp((1.6 - height) / 0.05, 0, 1);
  return [
    side * reach * (HALF_WIDTH * share + lift),
    height + lift * (1 - share),
    MIDDLE_Z - front * (reach * (HALF_LENGTH * share + lift) + chin)
  ];
}

// Heights of the lower edge all the way round.
const getClosedEdge = () => BOTTOM;
const getOpenEdge = (angle) => {
  const degrees = Math.abs(angle / DEGREE);
  return readTable(OPEN_EDGE, degrees > 180 ? 360 - degrees : degrees)[1];
};

// The painted shell from its lower edge to the crown.
function addShell({ add }, getEdge, { columns, rows }) {
  const angles = Array.from({ length: columns }, (_, i) => (i / columns) * Math.PI * 2);
  const levels = Array.from({ length: rows + 1 }, (_, i) =>
    // Closer together near the crown, where it curves most.
    Math.sin((i / rows) * (Math.PI / 2))
  );
  const shell = levels.map((level) =>
    angles.map((angle) => getShellPoint(angle, lerp(getEdge(angle), CROWN, level)))
  );
  add('helmet', sculpt(shell));
  // Rubber rim, and padding that hides that the shell has no thickness.
  const lining = [
    [0.004, -0.003],
    [-0.012, -0.004],
    [-0.01, 0.1]
  ].map(([lift, up]) =>
    angles.map((angle) => {
      // Going up it follows the shell from inside.
      const [x, , z] = getShellPoint(angle, getEdge(angle) + Math.max(up, 0), lift);
      return [x, getEdge(angle) + up, z];
    })
  );
  add('helmetTrim', sculpt(lining));
}

// A piece that lies on the shell, `reach` degrees to both sides of `middle`. `getHeights` gives its
// lower and upper edge for a share from -1 at one end to 1 at the other.
function addPatch({ add }, colour, { middle = 0, reach, getHeights, lift, steps }) {
  const shares = Array.from({ length: steps + 1 }, (_, i) => lerp(-1, 1, i / steps));
  const rows = [0, 0.5, 1].map((up) =>
    shares.map((share) => {
      const [low, high] = getHeights(share);
      const angle = (middle + share * reach) * DEGREE;
      return getShellPoint(angle, lerp(low, high, up), lift);
    })
  );
  add(colour, sculpt(rows, { isClosed: false }));
}

// Heights of a visor that gets narrower towards the sides, with rounded ends.
const taper = (low, high, share) => {
  const narrowing = Math.abs(share) ** 4;
  return [low + 0.018 * narrowing, high - 0.022 * narrowing];
};

// Dark shield in its rubber frame, with the hinges at the sides.
function addClosedVisor(shape, steps) {
  // The coarse shell of a distant one bulges through a visor that is closer.
  const visor = { reach: 78, lift: shape.isDetailed ? 0.005 : 0.013, steps };
  addPatch(shape, 'lenses', {
    ...visor,
    getHeights: (share) => taper(1.588, 1.682, share)
  });
  if (!shape.isDetailed) return;
  addPatch(shape, 'helmetTrim', {
    ...visor,
    reach: 82,
    lift: 0.0025,
    getHeights: (share) => taper(1.581, 1.689, share)
  });
  addHinges(shape, 80, 1.634);
  // Air holes in the chin guard and above the brow.
  addPatch(shape, 'helmetTrim', {
    reach: 13,
    lift: 0.002,
    steps: 2,
    getHeights: () => [1.541, 1.553]
  });
  for (const side of SIDES) {
    addPatch(shape, 'helmetTrim', {
      middle: side * 24,
      reach: 7,
      lift: 0.003,
      steps: 2,
      getHeights: () => [1.71, 1.717]
    });
  }
}

// Smoke-coloured shield pushed up over the brow.
function addRaisedVisor(shape, steps) {
  addPatch(shape, 'visor', {
    reach: 70,
    lift: 0.011,
    steps,
    getHeights: (share) =>
      taper(1.672 - 0.012 * share ** 2, 1.742 - 0.03 * share ** 2, share)
  });
  if (shape.isDetailed) addHinges(shape, 74, 1.655);
}

// Round knobs that a visor turns on.
function addHinges({ add }, degrees, height) {
  for (const side of SIDES) {
    const [x, y, z] = getShellPoint(side * degrees * DEGREE, height);
    const knob = [
      [x - side * 0.004, y, z, 0.014],
      [x + side * 0.007, y, z, 0.014],
      [x + side * 0.009, y, z, 0.001]
    ];
    add('helmetTrim', sculptAlong(knob, { sides: 6, across: [0, 1, 0] }));
  }
}

// Strap from the ears to under the chin.
function addStrap({ add }) {
  const strap = [
    [-0.094, 1.55, -0.028, 0.009],
    [-0.066, 1.517, -0.05, 0.009],
    [0, 1.503, -0.058, 0.009],
    [0.066, 1.517, -0.05, 0.009],
    [0.094, 1.55, -0.028, 0.009]
  ];
  add('helmetTrim', sculptAlong(strap, { sides: 4, across: [0, 0, 1], flatness: 0.25 }));
}

// Dark band from the brow over the crown to the lower edge at the back.
function addStripe({ add }, steps) {
  const halfWidth = 0.021;
  const front = [1.69, 1.72, 1.745, 1.765, CROWN];
  const back = [1.765, 1.745, 1.71, 1.66, 1.6, 1.545];
  const path = [...front.map((y) => [0, y]), ...back.map((y) => [Math.PI, y])].filter(
    (_, i) => steps > 4 || i % 2 === 0
  );
  const rows = path.map(([angle, height]) => {
    const [, y, z] = getShellPoint(angle, height, steps > 4 ? 0.0045 : 0.008);
    return [-1, 0, 1].map((side) => [
      side * halfWidth,
      side === 0 ? y : y - 0.0012,
      side === 0 ? z : z + Math.sign(MIDDLE_Z - z) * 0.0012
    ]);
  });
  add('lenses', sculpt(rows, { isClosed: false }));
}

// Slanting flash of paint on both sides.
function addSideFlash(shape, steps) {
  for (const side of SIDES) {
    addPatch(shape, 'helmetFlash', {
      middle: side * 128,
      reach: 36,
      lift: 0.002,
      steps,
      getHeights: (share) => {
        // From 0 beside the hinge to 1 at the back.
        const along = (1 + share * side) / 2;
        const low = lerp(1.605, 1.652, along);
        return [low, low + 0.045 * Math.sin(Math.PI * along ** 0.6) + 0.001];
      }
    });
  }
}

// Helmet of a rider, shaped for somebody who stands. It covers the whole face behind a dark visor,
// or if `isOpen` only the ears, with the visor pushed up. `hasStripe` adds a dark band over the
// top, and `hasStrap` one under the chin.
export function addHelmet(shape, { isOpen, hasStripe, hasStrap }) {
  const detail = DETAILS[shape.isDetailed ? 'near' : 'far'];
  addShell(shape, isOpen ? getOpenEdge : getClosedEdge, detail);
  if (isOpen) addRaisedVisor(shape, detail.patch);
  else addClosedVisor(shape, detail.patch);
  if (hasStripe) addStripe(shape, detail.patch);
  else if (shape.isDetailed) addSideFlash(shape, detail.patch);
  if (hasStrap && shape.isDetailed) addStrap(shape);
}

// A band of `colour` along the lower edge of an open helmet, from ear to ear round the back.
export function addHelmetRim(shape, colour) {
  const reach = 112;
  addPatch(shape, colour, {
    middle: 180,
    reach,
    lift: 0.003,
    steps: 10,
    getHeights(share) {
      const edge = getOpenEdge((180 + share * reach) * DEGREE);
      return [edge + 0.002, edge + 0.021];
    }
  });
}

// Flowers of five petals in `colour`, painted on both sides of a helmet.
export function addHelmetFlowers({ add }, colour) {
  // [degrees from the middle of the face, height, metres that a petal is long]
  const places = [
    [98, 1.655, 0.03],
    [126, 1.615, 0.024],
    [128, 1.7, 0.021]
  ];
  // [share of its length, half its width as a share of that]
  const outline = [
    [0.12, 0.05],
    [0.62, 0.3],
    [1, 0.03]
  ];
  for (const side of SIDES) {
    for (const [degrees, height, length] of places) {
      for (let petal = 0; petal < 5; petal++) {
        const turn = (petal / 5) * Math.PI * 2 + degrees;
        const rows = outline.map(([along, width]) =>
          [-1, 0, 1].map((edge) => {
            const across =
              (Math.cos(turn) * along - Math.sin(turn) * edge * width) * length;
            const up = (Math.sin(turn) * along + Math.cos(turn) * edge * width) * length;
            // The shell is about 0.13 m from its middle.
            return getShellPoint(
              side * (degrees * DEGREE + across / 0.13),
              height + up,
              0.0025
            );
          })
        );
        add(colour, sculpt(rows, { isClosed: false }));
      }
    }
  }
}
