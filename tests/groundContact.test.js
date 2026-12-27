import { describe, expect, it } from 'vitest';
import { getRestingHeight } from '../client/world/street/fallenPerson.js';
import { findGround, followGround } from '../client/world/street/groundContact.js';

describe('the ground under people', () => {
  const fall = { direction: { x: 1, z: 0 } };

  it('tilts a body that lies half on a kerb', () => {
    const kerb = (x) => (x > 0 ? 0.15 : 0);
    const { height, slope } = findGround(kerb, { x: -0.2, z: 0, fall });
    expect(slope).toBeGreaterThan(0.05);
    expect(height).toBeLessThan(0.1);
  });

  it('lets a body sink into a pothole instead of floating over it', () => {
    const hole = (x) => (Math.abs(x) < 1 ? -0.1 : 0);
    expect(findGround(hole, { x: 0, z: 0, fall }).height).toBeCloseTo(-0.1);
  });

  it('is followed smoothly over a kerb', () => {
    const found = { height: 0.15, slope: 0 };
    expect(followGround(null, found, 1 / 60)).toEqual(found);
    const { height } = followGround({ height: 0, slope: 0 }, found, 1 / 60);
    expect(height).toBeGreaterThan(0);
    expect(height).toBeLessThan(0.05);
  });

  it('is touched by tall, short, thin and broad people alike', () => {
    expect(getRestingHeight(0, { height: 1.05, build: 1 })).toBeCloseTo(0.92 * 1.05);
    const lying = (build) => getRestingHeight(Math.PI / 2, { height: 1, build });
    expect(lying(1.1)).toBeGreaterThan(lying(0.9));
  });
});
