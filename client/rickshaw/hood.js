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
const CORNER_RADIUS = 0.13;
const BACK = { bottomZ: 1.285, topZ: 1.24 };
const ROOF = {
  front: -0.985,
  back: BACK.topZ,
  frontEdgeY: 1.555,
  crownY: 1.735,
  rearCrownY: 1.68
};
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

function getBackPoint(x, y, raised = 0) {
  return [x, y, getBackZ(y) + raised];
}

// Half the roof's width at a point along its length, narrowing round the four corners.
function getRoofHalfWidth(z) {
  const { length, halfWidth, squareness } = FRONT_CORNER;
  const ahead = clamp((ROOF.front + length - z) / length, 0, 1);
  if (ahead > 0) return halfWidth * (1 - ahead ** squareness) ** (1 / squareness);
  const widening = lerp(
    halfWidth,
    HALF_WIDTH,
    quarterCircle(z - ROOF.front - length, 0.5)
  );
  return widening - CORNER_RADIUS * (1 - quarterCircle(ROOF.back - z, CORNER_RADIUS));
}

function getRoofEdgeY(z) {
  return lerp(ROOF.frontEdgeY, EDGE_Y, clamp((z - ROOF.front) / 0.8, 0, 1));
}

// Canvas roof, nearly flat, with round edges and a rounder back.
function createRoof() {
  const ribCount = 28;
  const profile = arch(0.42, 12);
  return loft(
    Array.from({ length: ribCount + 1 }, (_, i) => {
      const along = (1 - Math.cos((i / ribCount) * Math.PI)) / 2;
      const z = lerp(ROOF.front, ROOF.back, along);
      const sag = BARS.sag * Math.sin(((z - BARS.from) / BARS.spacing) * Math.PI) ** 2;
      const roundness =
        quarterCircle(z - ROOF.front, 0.3) * quarterCircle(ROOF.back - z, 0.26);
      const edgeY = getRoofEdgeY(z);
      const height =
        (lerp(ROOF.crownY, ROOF.rearCrownY, along) - sag - edgeY) * roundness;
      const halfWidth = getRoofHalfWidth(z);
      return profile.map(([across, up]) => [across * halfWidth, edgeY + height * up, z]);
    })
  );
}

// Front edge of the canvas behind the passenger's doorway, curving forward into the roof.
function getDoorwayZ(y) {
  const { backZ, cornerRadius } = DOORWAY;
  const curve = quarterCircle(EDGE_Y - y, cornerRadius);
  return backZ - cornerRadius * (1 - curve);
}

// Canvas beside the back seat, with a window, and its round corner towards the back.
function createHoodSide(side) {
  const getPoint = (z, y, raised = 0) => [side * (HALF_WIDTH + raised), y, z];
  const outer = spreadOutline(SIDE_WINDOW).map(([across, up]) => {
    const y = lerp(BOTTOM_Y, EDGE_Y, (up + 1) / 2);
    const z = lerp(getDoorwayZ(y), getBackZ(y) - CORNER_RADIUS, (across + 1) / 2);
    return [z, y];
  });
  const corner = loft(
    Array.from({ length: 7 }, (_, i) => {
      const angle = (i / 6) * (Math.PI / 2);
      const x = HALF_WIDTH - CORNER_RADIUS * (1 - Math.cos(angle));
      const back = CORNER_RADIUS * (1 - Math.sin(angle));
      return [BOTTOM_Y, 1.05, 1.28, EDGE_Y].map((y) => [side * x, y, getBackZ(y) - back]);
    })
  );
  const edgeHeights = [BOTTOM_Y, 1.05, 1.3, 1.38, 1.44, 1.48, 1.497];
  return {
    hood: [createSurround(getPoint, SIDE_WINDOW, outer), corner],
    trim: [createRim(getPoint, SIDE_WINDOW, 0.024, 0.006)],
    glass: [createPatch(getPoint, SIDE_WINDOW)],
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
  const halfWidth = HALF_WIDTH - CORNER_RADIUS;
  const outer = spreadOutline(BACK_WINDOW).map(([across, up]) => [
    across * halfWidth,
    lerp(BOTTOM_Y, EDGE_Y, (up + 1) / 2)
  ]);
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
