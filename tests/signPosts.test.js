import { Box3 } from 'three';
import { expect, it } from 'vitest';
import { createSignPosts } from '../client/world/street/furniture.js';

it('puts the back of every street sign at the height of that sign', () => {
  const sign = { x: 0, z: 0, yaw: 0, width: 2.6 };
  const posts = createSignPosts([
    { ...sign, y: 4.4 },
    { ...sign, x: 20, y: 2.6 },
    { ...sign, x: 40, y: 2.6 }
  ]);
  const tops = posts.children.map((child) => new Box3().setFromObject(child).max.y);
  expect(tops).toHaveLength(2);
  expect(tops[0]).toBeGreaterThan(4.4);
  expect(tops[0]).toBeLessThan(5.2);
  expect(tops[1]).toBeLessThan(3.4);
});
