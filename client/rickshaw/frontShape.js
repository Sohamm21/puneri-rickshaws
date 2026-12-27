import { clamp, easeBetween, lerp } from '../../shared/math.js';

// The front of the rickshaw as one curved surface: flat in the middle, with round corners. Metres,
// where x is right, y is up and -z is the front.
export const FRONT = { bottomY: 0.28, bandY: 0.9, topY: 1.57, sideZ: -0.66 };

// Higher makes the middle flatter and the corners tighter.
const SQUARENESS = 3.6;
const NOSE = { widest: 0.575, tipY: 0.78, tipZ: -1.18, curve: 1.2, narrowing: 0.3 };
const WINDSCREEN = { bottomZ: -1.163, topZ: -0.96, topHalfWidth: 0.555 };
// The hollow for the front wheel, with room for it to steer and to move up.
export const WHEEL_WELL = {
  halfWidth: 0.27,
  topHalfWidth: 0.13,
  topY: 0.625,
  backZ: -0.72,
  edge: 0.04
};

// Half the width of the front and how far forward it comes in the middle, at one height.
function getSection(y) {
  if (y > FRONT.bandY) {
    const share = (y - FRONT.bandY) / (FRONT.topY - FRONT.bandY);
    return {
      halfWidth: lerp(NOSE.widest, WINDSCREEN.topHalfWidth, share),
      endZ: lerp(WINDSCREEN.bottomZ, WINDSCREEN.topZ, share)
    };
  }
  const below = Math.max(0, NOSE.tipY - y);
  return {
    halfWidth: NOSE.widest - NOSE.narrowing * below ** 2,
    endZ: NOSE.tipZ + NOSE.curve * (y - NOSE.tipY) ** 2
  };
}

// Half the width of the hollow at one height. It is an arch, cut off flat at the top.
export function getWellHalfWidth(y) {
  const { halfWidth, topHalfWidth, topY } = WHEEL_WELL;
  const height = clamp((y - FRONT.bottomY) / (topY - FRONT.bottomY), 0, 1);
  return Math.max(topHalfWidth, halfWidth * Math.sqrt(1 - height ** 2));
}

// How far a point lies inside the hollow for the wheel, from 0 to 1.
function getWellShare(x, y) {
  const { topY, edge } = WHEEL_WELL;
  const inside = Math.min(getWellHalfWidth(y) - Math.abs(x), topY - y);
  return easeBetween(0, edge, inside);
}

// A point [x, y, z] on the front. `turn` goes from -1 at the left edge to 1 at the right one, and
// `raised` lifts it off the surface.
export function getFrontPoint(turn, y, raised = 0) {
  const { halfWidth, endZ } = getSection(y);
  const angle = Math.abs(turn) * (Math.PI / 2);
  const across = Math.sin(angle) ** (2 / SQUARENESS);
  const out = Math.max(0, Math.cos(angle)) ** (2 / SQUARENESS);
  const x = across * halfWidth;
  const z = lerp(FRONT.sideZ, endZ, out);
  const share = getWellShare(x, y);
  return [
    Math.sign(turn) * (x + raised * across ** 6),
    y,
    lerp(z, Math.max(z, WHEEL_WELL.backZ), share) - raised * out
  ];
}

// The `turn` at which the front is `x` metres from the middle.
export function getTurn(x, y) {
  const share = clamp(Math.abs(x) / getSection(y).halfWidth, 0, 1);
  return (Math.sign(x) * Math.asin(share ** (SQUARENESS / 2))) / (Math.PI / 2);
}

// Like `getFrontPoint`, for a point given in metres from the middle.
export function getFrontPointAt(x, y, raised = 0) {
  return getFrontPoint(getTurn(x, y), y, raised);
}
