// Outline of the city bus, in metres, heading for -z. The bodywork and the painted panels both
// use it, so the paint lies exactly on the body.
export const BUS = {
  front: -4.9,
  rear: 4.9,
  halfWidth: 1.2,
  bottom: 0.38,
  // The painted front, back and sides reach up to here, where the roof starts to curve in.
  shoulder: 2.66,
  axles: [-2.9, 2.5],
  wheelRadius: 0.48,
  // Straight part of the sides, between the round corners.
  side: { from: -4.42, to: 4.65 }
};

const FRONT_CORNER = 0.32;
const REAR_CORNER = 0.22;
// The windscreen leans back from this height up.
const LEAN_FROM = 1.1;
const LEAN = 0.08;

// How far back the front has leaned at height `y`.
export function getLean(y) {
  return Math.max(0, y - LEAN_FROM) * LEAN;
}

// How far a round corner has turned away from a flat end, `x` metres from the middle.
function getCornerDepth(x, radius) {
  const into = Math.max(0, Math.abs(x) - (BUS.halfWidth - radius));
  return radius - Math.sqrt(Math.max(0, radius ** 2 - into ** 2));
}

// z of the front bodywork.
export function getFrontAt(x, y) {
  return BUS.front + getLean(y) + getCornerDepth(x, FRONT_CORNER);
}

// z of the back bodywork.
export function getRearAt(x) {
  return BUS.rear - getCornerDepth(x, REAR_CORNER);
}

// Points around the bus at height `y`, starting and ending in the middle of the front. `inset`
// makes it smaller for the roof, and `steps` is the number of points per corner.
export function getRing(y, inset, steps) {
  const { halfWidth, front, rear } = BUS;
  const corners = [
    { side: 1, end: front + getLean(y), inward: 1, radius: FRONT_CORNER, isRising: true },
    { side: 1, end: rear, inward: -1, radius: REAR_CORNER, isRising: false },
    { side: -1, end: rear, inward: -1, radius: REAR_CORNER, isRising: true },
    {
      side: -1,
      end: front + getLean(y),
      inward: 1,
      radius: FRONT_CORNER,
      isRising: false
    }
  ];
  const middle = [0, y, front + getLean(y) + inset];
  const points = corners.flatMap(({ side, end, inward, radius, isRising }) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      // Goes from the flat end to the side, or the other way round.
      const angle = ((isRising ? i : steps - i) / steps) * (Math.PI / 2);
      const x = halfWidth - radius + radius * Math.sin(angle);
      const z = radius - radius * Math.cos(angle);
      return [side * (x - inset), y, end + inward * (z + inset)];
    })
  );
  return [middle, ...points, middle];
}
