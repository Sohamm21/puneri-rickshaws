import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { clamp, lerp } from '../../shared/math.js';
import { arch, limb, loft, quarterCircle } from '../geometry.js';
import {
  createPatch,
  createRim,
  createSurround,
  roundedOutline,
  spreadOutline
} from './windowPanel.js';

// All sizes are in metres. x is right, y is up and -z is the front.
const SIDES = [-1, 1];
const HALF_WIDTH = 0.62;
const BOTTOM_Y = 0.82;
const EDGE_Y = 1.5;
// The corners at the back get rounder towards the roof. Below they follow the panel over the engine.
const CORNER_RADIUS = { bottom: 0.14, top: 0.2 };
const CORNER_STEPS = 10;
const BACK = { bottomZ: 1.285, topZ: 1.24 };
const ROOF = {
  front: -0.985,
  back: BACK.topZ,
  frontEdgeY: 1.555,
  crownY: 1.735,
  rearCrownY: 1.68
};
const ROOF_ROUNDNESS = 0.6;
// How far from the back the roof begins to come down.
const REAR_ROUNDING = 0.42;
const ROOF_MIDDLE = 0.14;
// How the front corners of the roof follow the windscreen below.
const FRONT_CORNER = { length: 0.33, halfWidth: 0.585, squareness: 3.6 };
// The canvas hangs down a little between the bars that hold it up.
const BARS = { from: -0.8, spacing: 0.62, sag: 0.007 };
const DOORWAY = { backZ: 0.62, cornerRadius: 0.2 };

const SIDE_WINDOW = roundedOutline({
  across: 0.95,
  up: 1.19,
  halfWidth: 0.115,
  halfHeight: 0.19,
  radius: 0.05
});
const BACK_WINDOW = roundedOutline({
  up: 1.2,
  halfWidth: 0.33,
  halfHeight: 0.145,
  radius: 0.055,
  narrowing: 0.08
});

// Pale piping along an edge of the canvas. It is too thin to need many sides.
function createPiping(points) {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  return new TubeGeometry(curve, points.length * 2, 0.007, 4);
}

// Where the back of the hood is at a height. It leans forward a little.
function getBackZ(y) {
  return lerp(BACK.bottomZ, BACK.topZ, clamp((y - BOTTOM_Y) / (EDGE_Y - BOTTOM_Y), 0, 1));
}

// How round the corners at the back are at a height.
export function getCornerRadius(y) {
  const share = clamp((y - BOTTOM_Y) / (EDGE_Y - BOTTOM_Y), 0, 1);
  return lerp(CORNER_RADIUS.bottom, CORNER_RADIUS.top, share ** 3);
}

export function getBackPoint(x, y, raised = 0) {
  return [x, y, getBackZ(y) + raised];
}

// Half the roof's width at a point along its length, narrowing round the four corners.
export function getRoofHalfWidth(z) {
  const { length, halfWidth, squareness } = FRONT_CORNER;
  const ahead = clamp((ROOF.front + length - z) / length, 0, 1);
  if (ahead > 0) return halfWidth * (1 - ahead ** squareness) ** (1 / squareness);
  const widening = lerp(
    halfWidth,
    HALF_WIDTH,
    quarterCircle(z - ROOF.front - length, 0.5)
  );
  const { top } = CORNER_RADIUS;
  return widening - top * (1 - quarterCircle(ROOF.back - z, top));
}

export function getRoofEdgeY(z) {
  return lerp(ROOF.frontEdgeY, EDGE_Y, clamp((z - ROOF.front) / 0.8, 0, 1));
}

// How high the middle of the roof is above its edges at a point along its length.
function getRoofRise(z) {
  const along = (z - ROOF.front) / (ROOF.back - ROOF.front);
  const sag = BARS.sag * Math.sin(((z - BARS.from) / BARS.spacing) * Math.PI) ** 2;
  const roundness =
    quarterCircle(z - ROOF.front, 0.3) * quarterCircle(ROOF.back - z, REAR_ROUNDING);
  return (lerp(ROOF.crownY, ROOF.rearCrownY, along) - sag - getRoofEdgeY(z)) * roundness;
}

// Canvas roof, nearly flat, with round edges and a rounder back.
function createRoof() {
  const ribCount = 28;
  const profile = arch(ROOF_ROUNDNESS, 12);
  return loft(
    Array.from({ length: ribCount + 1 }, (_, i) => {
      const z = lerp(ROOF.front, ROOF.back, (1 - Math.cos((i / ribCount) * Math.PI)) / 2);
      const [edgeY, height] = [getRoofEdgeY(z), getRoofRise(z)];
      const halfWidth = getRoofHalfWidth(z);
      return profile.map(([across, up]) => [across * halfWidth, edgeY + height * up, z]);
    })
  );
}

// How high the canvas of the roof is at a place, or null beside it.
export function getRoofY(x, z) {
  const share = Math.abs(x) / getRoofHalfWidth(clamp(z, ROOF.front, ROOF.back));
  if (share > 1 || z < ROOF.front || z > ROOF.back) return null;
  const up = Math.max(0, 1 - share ** (2 / ROOF_ROUNDNESS)) ** (ROOF_ROUNDNESS / 2);
  return getRoofEdgeY(z) + getRoofRise(z) * up;
}

// A point [x, y, z] on the steep edge of the roof, `up` metres above where it begins and `raised` metres off it. It is
// where a line from the middle of the roof in the `direction` leaves it: 0 is the back and half a circle the front.
export function getRoofSkirtPoint(direction, up, raised = 0) {
  const [right, back] = [Math.sin(direction), Math.cos(direction)];
  const middleZ = clamp(ROOF_MIDDLE + back * 0.5, ROOF.front + 0.5, ROOF.back - 0.5);
  let [inside, outside] = [0.1, 1.2];
  for (let i = 0; i < 24; i++) {
    const distance = (inside + outside) / 2;
    const z = middleZ + back * distance;
    const y = getRoofY(right * distance, z);
    if (y !== null && y >= getRoofEdgeY(z) + up) inside = distance;
    else outside = distance;
  }
  const z = middleZ + back * inside;
  const out = inside + raised;
  return [right * out, getRoofEdgeY(z) + up, middleZ + back * out];
}

// Front edge of the canvas behind the passenger's doorway, curving forward into the roof.
function getDoorwayZ(y) {
  const { backZ, cornerRadius } = DOORWAY;
  const curve = quarterCircle(EDGE_Y - y, cornerRadius);
  return backZ - cornerRadius * (1 - curve);
}

// Canvas beside the back seat, with a window, and its round corner towards the back.
function createHoodSide(side) {
  // Both sides have to look outwards, or one would lie in its own shadow.
  const window = side === 1 ? [...SIDE_WINDOW].reverse() : SIDE_WINDOW;
  const getPoint = (z, y, raised = 0) => [side * (HALF_WIDTH + raised), y, z];
  const outer = spreadOutline(window).map(([across, up]) => {
    const y = lerp(BOTTOM_Y, EDGE_Y, (up + 1) / 2);
    const z = lerp(getDoorwayZ(y), getBackZ(y) - getCornerRadius(y), (across + 1) / 2);
    return [z, y];
  });
  const rows = Array.from({ length: CORNER_STEPS + 1 }, (_, i) => {
    const angle = (i / CORNER_STEPS) * (Math.PI / 2);
    return [BOTTOM_Y, 1, 1.15, 1.28, 1.4, EDGE_Y].map((y) => {
      const radius = getCornerRadius(y);
      const x = HALF_WIDTH - radius * (1 - Math.cos(angle));
      return [side * x, y, getBackZ(y) - radius * (1 - Math.sin(angle))];
    });
  });
  const corner = loft(side === 1 ? rows.reverse() : rows);
  const edgeHeights = [BOTTOM_Y, 1.05, 1.3, 1.38, 1.44, 1.48, 1.497];
  return {
    hood: [createSurround(getPoint, window, outer), corner],
    trim: [createRim(getPoint, window, 0.024, 0.006)],
    glass: [createPatch(getPoint, window)],
    chrome: [
      createPiping(
        edgeHeights.map((y) => [side * (HALF_WIDTH + 0.002), y, getDoorwayZ(y)])
      ),
      createPiping(
        [-0.9, -0.8, -0.66, -0.3, 0.1, 0.42].map((z) => [
          side * (getRoofHalfWidth(z) + 0.002),
          getRoofEdgeY(z),
          z
        ])
      )
    ]
  };
}

// Back of the hood with its wide window.
function createHoodBack() {
  const outer = spreadOutline(BACK_WINDOW).map(([across, up]) => {
    const y = lerp(BOTTOM_Y, EDGE_Y, (up + 1) / 2);
    return [across * (HALF_WIDTH - getCornerRadius(y)), y];
  });
  return {
    hood: [createSurround(getBackPoint, BACK_WINDOW, outer)],
    trim: [
      createRim(getBackPoint, BACK_WINDOW, 0.026, 0.006),
      limb([-0.5, BOTTOM_Y, 1.285], [0.5, BOTTOM_Y, 1.285], 0.012)
    ],
    glass: [createPatch(getBackPoint, BACK_WINDOW)]
  };
}

// The black canvas hood from the windscreen to the panel over the engine.
export function createHood() {
  return [{ hood: [createRoof()] }, createHoodBack(), ...SIDES.map(createHoodSide)];
}
