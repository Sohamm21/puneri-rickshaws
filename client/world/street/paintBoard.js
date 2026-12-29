import { clamp, lerp } from '../../../shared/math.js';

// Pieces that a rounded corner is made of.
const CORNER_PIECES = 4;
// Pixels are painted in square blocks of this size.
const BLOCK = 8;
// Pixels over which an edge fades. A little more than one keeps slanted lines from looking like stairs.
const SOFTNESS = 1.4;

// Points of the bend that cuts off a corner between its two neighbours, at most `radius` metres from it.
function bendCorner(corner, before, after, radius) {
  const towards = (other) => {
    const length = Math.hypot(other[0] - corner[0], other[1] - corner[1]);
    const share = Math.min(0.5, radius / length);
    return corner.map((value, axis) => lerp(value, other[axis], share));
  };
  const [from, to] = [towards(before), towards(after)];
  return Array.from({ length: CORNER_PIECES + 1 }, (_, piece) => {
    const t = piece / CORNER_PIECES;
    return corner.map(
      (value, axis) =>
        from[axis] * (1 - t) ** 2 + value * 2 * t * (1 - t) + to[axis] * t ** 2
    );
  });
}

// Rounds the corners of a closed outline of [x, y] points.
export function roundCorners(points, radius) {
  if (radius === 0) return points;
  return points.flatMap((corner, i) =>
    bendCorner(corner, points.at(i - 1), points[(i + 1) % points.length], radius)
  );
}

// Rounds the corners of a line, but not its ends.
export const roundLine = (points, radius) =>
  points.flatMap((corner, i) =>
    i === 0 || i === points.length - 1
      ? [corner]
      : bendCorner(corner, points[i - 1], points[i + 1], radius)
  );

// The smallest rectangle around points, as [left, bottom, right, top].
function findBounds(points, margin = 0) {
  const across = points.map(([x]) => x);
  const up = points.map(([, y]) => y);
  return [
    Math.min(...across) - margin,
    Math.min(...up) - margin,
    Math.max(...across) + margin,
    Math.max(...up) + margin
  ];
}

// Measures how far a place is from a line through points. Plain numbers in one list make it several times faster,
// and it runs for hundreds of thousands of pixels.
function createRuler(points, isClosed) {
  const ends = isClosed ? [...points, points[0]] : points;
  const places = Float64Array.from(ends.flat());
  const last = places.length - 2;

  // Distance squared to the nearest piece of the line, and below 0 inside a closed one.
  return function measure(x, y) {
    let nearest = Infinity;
    let isInside = false;
    for (let i = 0; i < last; i += 2) {
      const fromX = places[i];
      const fromY = places[i + 1];
      const alongX = places[i + 2] - fromX;
      const alongY = places[i + 3] - fromY;
      const lengthSquared = alongX * alongX + alongY * alongY || 1e-12;
      const share = ((x - fromX) * alongX + (y - fromY) * alongY) / lengthSquared;
      const t = share < 0 ? 0 : share > 1 ? 1 : share;
      const awayX = x - fromX - alongX * t;
      const awayY = y - fromY - alongY * t;
      const away = awayX * awayX + awayY * awayY;
      if (away < nearest) nearest = away;
      if (
        fromY > y !== places[i + 3] > y &&
        x < (alongX * (y - fromY)) / alongY + fromX
      ) {
        isInside = !isInside;
      }
    }
    return isClosed && isInside ? -nearest : nearest;
  };
}

// Shapes to paint. `distance` is how many metres a place is outside of the shape, and below 0 inside it.

// A closed outline.
export function polygon(points, radius = 0) {
  const outline = roundCorners(points, radius);
  const measure = createRuler(outline, true);
  return {
    bounds: findBounds(outline),
    distance(x, y) {
      const squared = measure(x, y);
      return squared < 0 ? -Math.sqrt(-squared) : Math.sqrt(squared);
    }
  };
}

// A line through points, with round ends.
export function line(points, width) {
  const measure = createRuler(points, false);
  return {
    bounds: findBounds(points, width / 2),
    distance: (x, y) => Math.sqrt(measure(x, y)) - width / 2
  };
}

export function circle(x, y, radius) {
  return {
    bounds: [x - radius, y - radius, x + radius, y + radius],
    distance: (atX, atY) => Math.hypot(atX - x, atY - y) - radius
  };
}

export const rectangle = (left, bottom, right, top, radius = 0) =>
  polygon(
    [
      [left, bottom],
      [right, bottom],
      [right, top],
      [left, top]
    ],
    radius
  );

// The part of a shape that lies at least `inset` metres inside another one.
export function clip(shape, other, inset = 0) {
  return {
    bounds: shape.bounds,
    distance: (x, y) => Math.max(shape.distance(x, y), other.distance(x, y) + inset)
  };
}

// Only the edge of a shape, `width` metres wide.
export function edgeOf({ bounds, distance }, width) {
  const half = width / 2;
  const margin = [-half, -half, half, half];
  return {
    bounds: bounds.map((value, i) => value + margin[i]),
    distance: (x, y) => Math.abs(distance(x, y)) - half
  };
}

// A picture in metres instead of pixels. It holds the colour, how rough and how metallic everything is, and how
// far it stands out, so that lines and edges catch the light. Nothing in it needs a browser.
//
// The colour says how much of the car's own paint is left, as its fourth value.
export function createPaintBoard(width, height) {
  const colours = new Uint8ClampedArray(width * height * 4);
  for (let i = 3; i < colours.length; i += 4) colours[i] = 255;
  const finishes = new Uint8ClampedArray(width * height * 2);
  const heights = new Float32Array(width * height);

  // Part of the picture. `left` and `bottom` are its corner in pixels, `from` is that corner in metres and `scale`
  // is [across, up] in pixels for each metre. A symmetric one is painted by the distance from its middle.
  function createArea({
    left,
    bottom,
    columns,
    rows,
    from,
    scale,
    isSymmetric = false,
    isSymmetricUp = false
  }) {
    const pixelSize = 2 / (scale[0] + scale[1]);

    // Calls `visit(first, low, last, high)` for every block of pixels within bounds, or for all there are.
    function visitBlocks(bounds, visit) {
      const find = (value, axis, most) =>
        clamp(Math.floor((value - from[axis]) * scale[axis]), 0, most);
      const [first, low, last, high] = bounds
        ? [
            isSymmetric ? 0 : find(bounds[0] - pixelSize, 0, columns),
            isSymmetricUp ? 0 : find(bounds[1] - pixelSize, 1, rows),
            find(bounds[2] + pixelSize, 0, columns - 1) + 1,
            find(bounds[3] + pixelSize, 1, rows - 1) + 1
          ]
        : [0, 0, columns, rows];
      for (let row = low; row < high; row += BLOCK) {
        for (let column = first; column < last; column += BLOCK) {
          visit(column, row, Math.min(column + BLOCK, last), Math.min(row + BLOCK, high));
        }
      }
    }

    // Place of a column and row in metres. They can lie between two pixels.
    const readX = (column) => {
      const x = from[0] + (column + 0.5) / scale[0];
      return isSymmetric ? Math.abs(x) : x;
    };
    const readY = (row) => {
      const y = from[1] + (row + 0.5) / scale[1];
      return isSymmetricUp ? Math.abs(y) : y;
    };
    const blockReach = (BLOCK / 2) * Math.hypot(1 / scale[0], 1 / scale[1]);

    // Paints a shape. `colour` is [red, green, blue], or a function of (x, y, distance) that returns that, and
    // `paintLeft` the share of the car's paint that shows through. `rise` is how far it stands out in metres, or
    // a function like `colour`, and it rises over the first `bevel` metres from the edge. `opacity` can be a function too.
    function paint(
      { bounds, distance },
      {
        colour = null,
        paintLeft = 0,
        roughness = 0.5,
        metalness = 0,
        opacity = 1,
        rise = 0,
        bevel = 0.004
      }
    ) {
      const pick = typeof colour === 'function' ? colour : () => colour;
      const lift = typeof rise === 'function' ? rise : () => rise;
      const show = typeof opacity === 'function' ? opacity : () => opacity;
      const needsDistance = [colour, rise, opacity].some(
        (value) => typeof value === 'function' && value.length > 2
      );
      const deepest = -Math.max(bevel, pixelSize);

      function paintPixel(pixel, x, y, away) {
        const cover = clamp(0.5 - away / pixelSize / SOFTNESS, 0, 1);
        if (cover === 0) return;
        if (rise !== 0) {
          heights[pixel] += lift(x, y, away) * clamp(-away / bevel, 0, 1);
        }
        if (colour === null) return;
        const share = cover * show(x, y, away);
        const values = pick(x, y, away);
        const at = pixel * 4;
        for (let i = 0; i < 3; i++) {
          colours[at + i] = lerp(colours[at + i], values[i], share);
        }
        colours[at + 3] = lerp(colours[at + 3], paintLeft * 255, share);
        finishes[pixel * 2] = lerp(finishes[pixel * 2], roughness * 255, share);
        finishes[pixel * 2 + 1] = lerp(finishes[pixel * 2 + 1], metalness * 255, share);
      }

      visitBlocks(bounds, (first, low, last, high) => {
        // Most blocks lie wholly outside of the shape or deep inside it, where the distance does not matter.
        const inMiddle = distance(
          readX((first + last - 1) / 2),
          readY((low + high - 1) / 2)
        );
        if (inMiddle > blockReach + pixelSize) return;
        const isDeep = !needsDistance && inMiddle + blockReach < deepest;
        for (let row = low; row < high; row++) {
          const y = readY(row);
          for (let column = first; column < last; column++) {
            const x = readX(column);
            const away = isDeep ? inMiddle : distance(x, y);
            paintPixel((bottom + row) * width + left + column, x, y, away);
          }
        }
      });
    }

    // Lets everything stand out by `getRise(x, y)` metres.
    function shape(getRise) {
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const pixel = (bottom + row) * width + left + column;
          heights[pixel] += getRise(readX(column), readY(row));
        }
      }
    }

    // Writes how the area slopes and shines into `details`, four values for each pixel.
    function finish(details) {
      for (let row = 0; row < rows; row++) {
        const below = row > 0 ? -width : 0;
        const above = row < rows - 1 ? width : 0;
        for (let column = 0; column < columns; column++) {
          const pixel = (bottom + row) * width + left + column;
          const before = column > 0 ? -1 : 0;
          const after = column < columns - 1 ? 1 : 0;
          const across =
            ((heights[pixel + after] - heights[pixel + before]) * scale[0]) /
            (after - before);
          const up =
            ((heights[pixel + above] - heights[pixel + below]) * scale[1] * width) /
            (above - below);
          const length = Math.sqrt(across * across + up * up + 1);
          details[pixel * 4] = (0.5 - across / length / 2) * 255;
          details[pixel * 4 + 1] = (0.5 - up / length / 2) * 255;
          details[pixel * 4 + 2] = finishes[pixel * 2];
          details[pixel * 4 + 3] = finishes[pixel * 2 + 1];
        }
      }
    }

    return { paint, shape, finish };
  }

  return { width, height, colours, createArea };
}
