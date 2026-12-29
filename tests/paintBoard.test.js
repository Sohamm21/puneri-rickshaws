import { describe, expect, it } from 'vitest';
import {
  circle,
  clip,
  createPaintBoard,
  line,
  rectangle,
  roundCorners
} from '../client/world/street/paintBoard.js';

const SIZE = 64;
const SCALE = 32;

// A board of 2 by 2 metres with one area from [0, 0].
function createBoard(options = {}) {
  const board = createPaintBoard(SIZE, SIZE);
  const area = board.createArea({
    left: 0,
    bottom: 0,
    columns: SIZE,
    rows: SIZE,
    from: [0, 0],
    scale: [SCALE, SCALE],
    ...options
  });
  const read = (x, y) => {
    const at = (Math.floor(y * SCALE) * SIZE + Math.floor(x * SCALE)) * 4;
    return [...board.colours.slice(at, at + 4)];
  };
  return { board, area, read };
}

describe('shapes', () => {
  it('know how far away a place is', () => {
    expect(rectangle(0, 0, 2, 1).distance(1, 0.5)).toBeCloseTo(-0.5);
    expect(rectangle(0, 0, 2, 1).distance(3, 0.5)).toBeCloseTo(1);
    expect(circle(0, 0, 1).distance(0, 3)).toBeCloseTo(2);
    expect(
      line(
        [
          [0, 0],
          [2, 0]
        ],
        0.2
      ).distance(1, 0.5)
    ).toBeCloseTo(0.4);
    expect(clip(circle(0, 0, 1), rectangle(0, -1, 1, 1)).distance(-0.5, 0)).toBeCloseTo(
      0.5
    );
  });

  it('get round corners that stay inside the outline', () => {
    const square = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ];
    const round = roundCorners(square, 0.2);
    expect(round.length).toBeGreaterThan(square.length);
    for (const [x, y] of round) {
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(x, y)).toBeLessThanOrEqual(1);
    }
    expect(round).not.toContainEqual([0, 0]);
  });
});

describe('a paint board', () => {
  it('starts as bare paint and covers it with what is painted', () => {
    const { area, read } = createBoard();
    area.paint(rectangle(0.5, 0.5, 1.5, 1.5), { colour: [200, 10, 20] });
    expect(read(0.2, 0.2)).toEqual([0, 0, 0, 255]);
    expect(read(1, 1)).toEqual([200, 10, 20, 0]);
  });

  it('gives a straight line the same width all along', () => {
    const { area, read } = createBoard();
    area.paint(
      line(
        [
          [-1, 1],
          [3, 1]
        ],
        0.1
      ),
      { colour: [255, 255, 255] }
    );
    const first = [0.9, 0.95, 1, 1.05, 1.1].map((y) => read(0.1, y)[0]);
    for (let x = 0.2; x < 2; x += 0.1) {
      expect([0.9, 0.95, 1, 1.05, 1.1].map((y) => read(x, y)[0])).toEqual(first);
    }
  });

  it('is the same on both sides of the middle of a symmetric area', () => {
    const { area, read } = createBoard({ from: [-1, 0], isSymmetric: true });
    area.paint(rectangle(0.4, 0.5, 0.7, 1), { colour: [90, 0, 0] });
    // `read` counts from the left edge, which is a metre left of the middle.
    expect(read(1.55, 0.75)[0]).toBe(90);
    expect(read(0.45, 0.75)[0]).toBe(90);
  });

  it('slopes at the edge of what stands out, and nowhere else', () => {
    const { board, area } = createBoard();
    area.paint(rectangle(0.5, -1, 1.5, 3), { rise: 0.1, bevel: 0.1 });
    const details = new Uint8ClampedArray(SIZE * SIZE * 4);
    area.finish(details);
    const readSlope = (x) => details[(32 * SIZE + Math.floor(x * SCALE)) * 4];
    expect(board.width).toBe(SIZE);
    expect(readSlope(0.55)).toBeLessThan(100);
    expect(readSlope(1)).toBe(128);
    expect(readSlope(1.45)).toBeGreaterThan(155);
  });
});
