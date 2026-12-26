import { describe, expect, it } from 'vitest';
import { angleDifference, moveTowards, smoothingFactor } from '../shared/math.js';

describe('math', () => {
  it('takes the short way round when angles wrap', () => {
    expect(angleDifference(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(angleDifference(-3, 3)).toBeCloseTo(6 - 2 * Math.PI);
  });

  it('moves towards a target without overshooting', () => {
    expect(moveTowards(0, 10, 3)).toBe(3);
    expect(moveTowards(9, 10, 3)).toBe(10);
    expect(moveTowards(0, -10, 3)).toBe(-3);
  });

  it('smooths by the same amount in one step or two half steps', () => {
    const remainingAfterHalf = 1 - smoothingFactor(5, 0.05);
    expect(1 - smoothingFactor(5, 0.1)).toBeCloseTo(remainingAfterHalf ** 2);
  });
});
