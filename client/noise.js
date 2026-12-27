import { lerp } from '../shared/math.js';

const smooth = (share) => share * share * (3 - 2 * share);

// Smooth random values from 0 to 1 on a grid of `cells` by `cells`, for x and y from 0 to 1. It
// repeats at the edges, so the pattern tiles.
export function createNoiseLayer(cells, random) {
  const grid = Array.from({ length: cells * cells }, random);
  const valueAt = (column, row) => grid[(row % cells) * cells + (column % cells)];
  return (x, y) => {
    const column = Math.floor(x * cells);
    const row = Math.floor(y * cells);
    const across = smooth(x * cells - column);
    return lerp(
      lerp(valueAt(column, row), valueAt(column + 1, row), across),
      lerp(valueAt(column, row + 1), valueAt(column + 1, row + 1), across),
      smooth(y * cells - row)
    );
  };
}
