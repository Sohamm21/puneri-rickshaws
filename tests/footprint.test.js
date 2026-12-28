import { describe, expect, it } from 'vitest';
import { areTouching, getPushOut } from '../shared/street/footprint.js';

it('knows vehicles side by side from overlapping ones', () => {
  const size = { halfWidth: 0.3, halfLength: 0.9 };
  const at = (x, yaw = 0) => ({ x, z: 0, yaw });
  expect(areTouching(at(0), at(0.7), size)).toBe(false);
  expect(areTouching(at(0), at(0.4), size)).toBe(true);
  expect(areTouching(at(0), at(0.7, Math.PI / 2), size)).toBe(true);
});

describe('getPushOut', () => {
  const size = { halfWidth: 1, halfLength: 2, yaw: 0 };

  it('finds the shortest way out', () => {
    const pushOut = getPushOut({ ...size, x: 1.7, z: 0 }, { ...size, x: 0, z: 0 });
    expect(pushOut.x).toBeCloseTo(1);
    expect(pushOut.z).toBeCloseTo(0);
    expect(pushOut.depth).toBeCloseTo(0.3);
  });

  it('returns nothing for vehicles that are apart', () => {
    expect(getPushOut({ ...size, x: 2.1, z: 0 }, { ...size, x: 0, z: 0 })).toBeNull();
  });
});
