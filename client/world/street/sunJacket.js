import { getTorsoPoint } from './bodyShape.js';
import { sculpt } from './roundedShape.js';

// How far each edge is from the middle of the front, in radians.
const OPENING = 0.42;
// It gets a little wider towards its hem.
// Far away it has fewer sides, which cut its corners.
const LIFT = { detailed: 0.009, plain: 0.017 };
const FLARE = 0.1;
const HEIGHTS = {
  detailed: [0.93, 0.99, 1.08, 1.17, 1.25, 1.33, 1.39, 1.455],
  plain: [0.93, 1.17, 1.32, 1.455]
};

// Light cotton jacket against the sun, worn open over a kurti. Its sleeves are those of addArms.
export function addSunJacket(shape) {
  const { add, isDetailed } = shape;
  const detail = isDetailed ? 'detailed' : 'plain';
  const sides = isDetailed ? 11 : 8;
  // From the left edge round the back to the right one.
  const rowAt = (getPoint) =>
    Array.from({ length: sides + 1 }, (_, i) =>
      getPoint(OPENING + (i / sides) * (Math.PI - OPENING) * 2)
    );
  const rows = HEIGHTS[detail].map((y) =>
    rowAt((angle) =>
      getTorsoPoint(shape, angle, y, LIFT[detail] + FLARE * Math.max(0, 1.02 - y))
    )
  );
  add('jacket', sculpt(rows, { isClosed: false }));
}
