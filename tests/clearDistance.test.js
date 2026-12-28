import { expect, it } from 'vitest';
import { createClearDistance, getSquare } from '../shared/street/outlines.js';

it('stops the view at a trunk, and sees past it on both sides', () => {
  const getClearDistance = createClearDistance([
    { outline: getSquare({ x: 0, z: 5 }, 0.4) }
  ]);
  expect(getClearDistance(0, 0, 0, 1)).toBeCloseTo(4.6);
  expect(getClearDistance(0.5, 0, 0, 1)).toBe(Infinity);
  expect(getClearDistance(0, 0, 0, -1)).toBe(Infinity);
});
