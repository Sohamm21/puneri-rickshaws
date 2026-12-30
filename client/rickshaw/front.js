import { lerp } from '../../shared/math.js';
import { box, disc, limb, loft, tube, wrap } from '../geometry.js';
import {
  FRONT,
  getFrontPoint,
  getFrontPointAt,
  getTurn,
  getWellHalfWidth,
  WHEEL_WELL
} from './frontShape.js';
import {
  createPatch,
  createRim,
  createSurround,
  roundedOutline,
  spreadOutline
} from './windowPanel.js';

const SIDES = [-1, 1];
const THIN = { capSegments: 1, sides: 6 };

// Where the two headlights are, on the right side. The glow in headlight.js uses it too.
export const HEADLIGHT = { x: 0.3, y: 0.775, z: -1.19, radius: 0.078 };

// The number plate above the badge.
export const FRONT_PLATE = {
  up: 0.94,
  halfWidth: 0.115,
  halfHeight: 0.045,
  radius: 0.01
};

export const WINDSCREEN = roundedOutline({
  up: 1.29,
  halfWidth: 0.485,
  halfHeight: 0.23,
  radius: 0.075
});

// Black shell below the windscreen, with a hollow for the front wheel. Its rows and columns run
// along the edges of the hollow, or those would look like a staircase.
function createNose() {
  const { topY, edge } = WHEEL_WELL;
  const heights = [
    ...[0, 0.3, 0.55, 0.75, 0.9].map((share) => lerp(FRONT.bottomY, topY - edge, share)),
    ...[1, 0.5, 0].map((share) => topY - edge * share),
    ...[0.12, 0.3, 0.5, 0.75, 1].map((share) => lerp(topY, FRONT.bandY, share))
  ];
  return loft(
    heights.map((y) => {
      const wellHalfWidth = getWellHalfWidth(y);
      const wellTurn = getTurn(wellHalfWidth, y);
      const right = [
        ...[edge, edge / 2].map((inside) => getTurn(wellHalfWidth - inside, y)),
        ...[0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((share) =>
          lerp(wellTurn, 1, share)
        )
      ];
      const left = right.map((turn) => -turn).reverse();
      return [...left, 0, ...right].map((turn) => getFrontPoint(turn, y));
    })
  );
}

// Yellow frame around the windscreen, with the wide band below it.
function createWindscreenFrame() {
  const inner = WINDSCREEN.map(([x, y]) => [getTurn(x, y), y]);
  const outer = spreadOutline(WINDSCREEN).map(([across, up]) => {
    const y = lerp(FRONT.bandY, FRONT.topY, (up + 1) / 2);
    return [Math.abs(across) === 1 ? across : getTurn(across * 0.575, y), y];
  });
  return createSurround(getFrontPoint, inner, outer, 5);
}

// Dark panel, headlight and indicator on one side.
function createLamps(side) {
  const { x, y, z, radius } = HEADLIGHT;
  const panel = roundedOutline({
    across: side * 0.335,
    up: y,
    halfWidth: 0.17,
    halfHeight: 0.1,
    radius: 0.055
  });
  const indicator = roundedOutline({
    across: side * 0.43,
    up: 0.975,
    halfWidth: 0.075,
    halfHeight: 0.025,
    radius: 0.012
  });
  return {
    trim: [createPatch(getFrontPointAt, panel, { raised: 0.012, isCurved: true })],
    chrome: [disc(radius + 0.013, 0.05, side * x, y, z + 0.018)],
    headlight: [disc(radius, 0.02, side * x, y, z)],
    indicator: [createPatch(getFrontPointAt, indicator, { raised: 0.016 })]
  };
}

// The shape of the number plate, bent like the front. numberPlates.js paints it.
export function createFrontPlate() {
  return createPatch(getFrontPointAt, roundedOutline(FRONT_PLATE), { raised: 0.014 });
}

// Vent and plain badge in the middle of the front.
function createCentre() {
  const vent = roundedOutline({
    up: 0.72,
    halfWidth: 0.115,
    halfHeight: 0.065,
    radius: 0.02,
    narrowing: -0.25
  });
  const badge = roundedOutline({
    up: 0.822,
    halfWidth: 0.05,
    halfHeight: 0.03,
    radius: 0.014,
    narrowing: -0.15
  });
  const slats = Array.from({ length: 5 }, (_, i) => {
    const y = 0.675 + i * 0.0225;
    const halfWidth = 0.088 + i * 0.006;
    const z = getFrontPointAt(0, y)[2];
    return box(halfWidth * 2, 0.009, 0.022, 0, y, z);
  });
  return {
    paint: slats,
    trim: [
      createPatch(getFrontPointAt, vent, { raised: 0.004 }),
      createPatch(getFrontPointAt, badge, { raised: 0.014 })
    ],
    chrome: [createRim(getFrontPointAt, badge, 0.012, 0.018)]
  };
}

// Round mirror on a bent stalk at the edge of the windscreen.
export function createMirror(side) {
  const middle = [side * 0.72, 1.37, -0.86];
  return {
    trim: [
      limb([side * 0.565, 1.16, -0.74], [side * 0.68, 1.2, -0.86], 0.009, THIN),
      limb([side * 0.68, 1.2, -0.86], [side * 0.72, 1.33, -0.87], 0.009, THIN),
      disc(0.075, 0.03, ...middle)
    ],
    chrome: [disc(0.066, 0.006, middle[0], middle[1], middle[2] + 0.016)]
  };
}

// The inside of the front: a wall behind the wheel and the top of the dashboard.
function createInside() {
  const legShield = box(1.0, 0.62, 0.03, 0, 0.6, -0.685);
  const dashboard = wrap(
    [
      { y: 0.985, halfWidth: 0.565, sideZ: -0.66, endZ: -1.12 },
      { y: 0.99, halfWidth: 0.01, sideZ: -0.66, endZ: -0.67 }
    ],
    0.55
  );
  return { trim: [legShield, dashboard] };
}

// Wiper parked along the bottom edge of the glass.
export function createWiper() {
  const blade = [0.12, 0, -0.12, -0.24, -0.34].map((x) =>
    getFrontPointAt(x, 1.092, 0.016)
  );
  return tube([getFrontPointAt(0.2, 1.055, 0.022), ...blade], 0.006);
}

// Everything from the front bumper to the edge of the driver's doorway.
export function createFront() {
  return [
    {
      paint: [createNose()],
      yellow: [createWindscreenFrame()],
      trim: [createRim(getFrontPointAt, WINDSCREEN, 0.036, 0.012), createWiper()],
      glass: [createPatch(getFrontPointAt, WINDSCREEN, { isCurved: true })]
    },
    createCentre(),
    createInside(),
    ...SIDES.flatMap((side) => [createLamps(side), createMirror(side)])
  ];
}
