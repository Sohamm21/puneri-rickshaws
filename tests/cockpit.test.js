import { describe, expect, it } from 'vitest';
import { getNeedleTurn } from '../client/rickshaw/cockpit.js';

describe('speedometer', () => {
  it('turns its needle clockwise with the speed, in reverse too', () => {
    expect(getNeedleTurn(10)).toBeLessThan(getNeedleTurn(5));
    expect(getNeedleTurn(-5)).toBe(getNeedleTurn(5));
    // 40 km/h is in the middle of the dial.
    expect(getNeedleTurn(40 / 3.6)).toBeCloseTo(0);
  });

  it('stops at the end of the dial', () => {
    expect(getNeedleTurn(100)).toBe(getNeedleTurn(50));
  });
});
