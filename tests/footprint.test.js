import { expect, it } from 'vitest';
import { areTouching } from '../shared/map/footprint.js';

it('knows vehicles side by side from overlapping ones', () => {
  const size = { halfWidth: 0.3, halfLength: 0.9 };
  const at = (x, yaw = 0) => ({ x, z: 0, yaw });
  expect(areTouching(at(0), at(0.7), size)).toBe(false);
  expect(areTouching(at(0), at(0.4), size)).toBe(true);
  expect(areTouching(at(0), at(0.7, Math.PI / 2), size)).toBe(true);
});
