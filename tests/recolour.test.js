import * as THREE from 'three';
import { beforeEach, expect, it } from 'vitest';
import { bakeParts, recolour, shareShape } from '../client/recolour.js';

const box = () => new THREE.BoxGeometry(1, 1, 1);
let shape;

beforeEach(() => {
  shape = bakeParts([
    // Without any blue, like the yellow of the classic auto.
    { name: 'frame', geometry: box(), colour: 0xf2a100, finish: [0.3, 0] },
    { name: 'lamp', geometry: box(), colour: 0xffffff, finish: [0.2, 0, 3] }
  ]);
});
const getColour = (geometry, i) =>
  new THREE.Color().fromBufferAttribute(geometry.attributes.color, i).getHex();

it('paints one part and leaves the others', () => {
  recolour(shape, { frame: { colour: 0x2060a0, finish: [0.6, 0.5], wear: 1 } });
  expect(getColour(shape, 0)).toBe(0x2060a0);
  expect(getColour(shape, 40)).toBe(0xffffff);
  expect(shape.attributes.finish.getX(0)).toBeCloseTo(0.6);
  expect(shape.attributes.finish.getZ(40)).toBe(3);
  expect(shape.attributes.wear.getX(0)).toBe(1);
  expect(shape.attributes.wear.getX(40)).toBe(0);
  recolour(shape, {});
  expect(getColour(shape, 0)).toBe(0xf2a100);
  expect(shape.attributes.wear.getX(0)).toBe(0);
});

it('hides a part and shows it again where it was', () => {
  const before = shape.attributes.position.array.slice();
  recolour(shape, { frame: { isHidden: true } });
  const { array } = shape.attributes.position;
  expect(new Set(array.slice(0, 36 * 3)).size).toBeLessThanOrEqual(2);
  recolour(shape, { frame: { isHidden: true } });
  recolour(shape, {});
  expect(shape.attributes.position.array).toEqual(before);
});

it('shares all but the paint with a copy', () => {
  const copy = shareShape(shape);
  recolour(copy, { frame: { colour: 0x101010 } });
  expect(copy.attributes.position).toBe(shape.attributes.position);
  expect(getColour(copy, 0)).toBe(0x101010);
  expect(getColour(shape, 0)).toBe(0xf2a100);
});
