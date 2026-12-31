import { ShapeUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { traceShapes } from '../client/world/street/raisedLetters.js';

const SIZE = 40;

// A drawing of whatever `isInk` says is dark, by the distance of a pixel from the middle.
const draw = (isInk) => ({
  height: SIZE,
  getInk: (x, y) => (isInk(Math.hypot(x - SIZE / 2, y - SIZE / 2), x) ? 255 : 0)
});
const getArea = (points) => Math.abs(ShapeUtils.area(points));

describe('raised letters', () => {
  it('keep the outside of a ring and its hole', () => {
    const shapes = traceShapes(
      draw((away) => away < 15 && away > 7),
      0,
      SIZE - 1
    );
    expect(shapes).toHaveLength(1);
    const [{ holes }] = shapes;
    expect(holes).toHaveLength(1);
    expect(getArea(shapes[0].getPoints())).toBeGreaterThan(Math.PI * 14 ** 2);
    expect(getArea(shapes[0].getPoints())).toBeLessThan(Math.PI * 16 ** 2);
    expect(getArea(holes[0].getPoints())).toBeGreaterThan(Math.PI * 6 ** 2);
    expect(getArea(holes[0].getPoints())).toBeLessThan(Math.PI * 8 ** 2);
  });

  it('stay complete when they are cut into slices', () => {
    const drawing = draw((away) => away < 15);
    const areas = [
      [0, 20],
      [20, SIZE - 1]
    ].flatMap(([from, to]) =>
      traceShapes(drawing, from, to).map((shape) => getArea(shape.getPoints()))
    );
    expect(areas).toHaveLength(2);
    // Both slices have the column where they meet.
    const whole = areas[0] + areas[1];
    expect(whole).toBeGreaterThan(Math.PI * 14.5 ** 2);
    expect(whole).toBeLessThan(Math.PI * 16 ** 2);
  });

  it('are two shapes for two spots', () => {
    const shapes = traceShapes(
      draw((_, x) => x > 5 && x < 34 && (x < 15 || x > 25)),
      0,
      SIZE - 1
    );
    expect(shapes.map(({ holes }) => holes.length)).toEqual([0, 0]);
  });
});
