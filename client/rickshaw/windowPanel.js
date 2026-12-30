import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../shared/math.js';
import { loft } from '../geometry.js';

const CORNER_STEPS = 4;
const EDGE_STEPS = 5;
// Width of the sloping edge of something raised, in metres.
const SLOPE = 0.008;
const CORNERS = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1]
];

// Closed outline of a rectangle with round corners, as [across, up] points in metres.
// `narrowing` is the share of its width that it loses towards the top.
export function roundedOutline({
  across = 0,
  up,
  halfWidth,
  halfHeight,
  radius,
  narrowing = 0
}) {
  const corners = CORNERS.map(([signX, signY], corner) =>
    Array.from({ length: CORNER_STEPS + 1 }, (_, i) => {
      const angle = (corner + i / CORNER_STEPS) * (Math.PI / 2);
      return [
        signX * (halfWidth - radius) + radius * Math.cos(angle),
        signY * (halfHeight - radius) + radius * Math.sin(angle)
      ];
    })
  );
  const points = corners.flatMap((corner, i) => {
    const from = corner[CORNER_STEPS];
    const to = corners[(i + 1) % corners.length][0];
    // The edges have points along them too, so they can follow a curved surface.
    const edge = Array.from({ length: EDGE_STEPS - 1 }, (_, step) => {
      const share = (step + 1) / EDGE_STEPS;
      return [lerp(from[0], to[0], share), lerp(from[1], to[1], share)];
    });
    return [...corner, ...edge];
  });
  return [...points, points[0]].map(([x, y]) => {
    const share = (y / halfHeight + 1) / 2;
    return [across + x * (1 - narrowing * share), up + y];
  });
}

// Middle of an outline, and half its size each way.
function getMiddle(outline) {
  const [across, up] = [0, 1].map((axis) => outline.map((point) => point[axis]));
  const [left, right] = [Math.min(...across), Math.max(...across)];
  const [bottom, top] = [Math.min(...up), Math.max(...up)];
  return {
    x: (left + right) / 2,
    y: (bottom + top) / 2,
    halfWidth: (right - left) / 2,
    halfHeight: (top - bottom) / 2
  };
}

// The same outline made larger by `width` on every side, or smaller if it is negative.
export function growOutline(outline, width) {
  const { x, y, halfWidth, halfHeight } = getMiddle(outline);
  return outline.map(([across, up]) => [
    x + (across - x) * (1 + width / halfWidth),
    y + (up - y) * (1 + width / halfHeight)
  ]);
}

// Moves an outline out to the edges of the rectangle around a window, which is -1 to 1 each way.
// Gives [across, up] for every point, for a panel that has the window in it.
export function spreadOutline(outline) {
  const { x, y, halfWidth, halfHeight } = getMiddle(outline);
  return outline.map(([across, up]) => {
    const shareX = (across - x) / halfWidth;
    const shareY = (up - y) / halfHeight;
    const furthest = Math.max(Math.abs(shareX), Math.abs(shareY));
    return [shareX / furthest, shareY / furthest];
  });
}

// Bodywork around an opening, from its outline to an outer one with as many points.
// `pointAt(across, up, raised)` puts a point on the surface that the panel belongs to.
export function createSurround(pointAt, inner, outer, steps = 4) {
  return loft(
    Array.from({ length: steps + 1 }, (_, step) =>
      inner.map(([across, up], i) =>
        pointAt(
          lerp(across, outer[i][0], step / steps),
          lerp(up, outer[i][1], step / steps),
          0
        )
      )
    )
  );
}

// Fills an outline, standing out from the surface by `raised` with a sloping edge.
export function createPatch(pointAt, outline, { raised = 0, isCurved = false } = {}) {
  const top = raised > 0 ? growOutline(outline, -SLOPE) : outline;
  const middle = getMiddle(top);
  const sizes = isCurved ? [1, 0.5, 0] : [1, 0];
  const rows = sizes.map((size) =>
    top.map(([x, y]) => pointAt(lerp(middle.x, x, size), lerp(middle.y, y, size), raised))
  );
  if (raised === 0) return loft(rows);
  // Apart from the top, or light would run round the edge as if it were a cushion.
  const slope = loft([outline.map(([x, y]) => pointAt(x, y, 0)), rows[0]]);
  return mergeGeometries([slope, loft(rows)]);
}

// Raised strip along an outline, such as the rubber around a window.
export function createRim(pointAt, outline, width, raised) {
  const strips = [
    [-width / 2, 0],
    [0, raised],
    [width / 2, 0]
  ];
  return loft(
    strips.map(([grown, height]) =>
      growOutline(outline, grown).map(([x, y]) => pointAt(x, y, height))
    )
  );
}
