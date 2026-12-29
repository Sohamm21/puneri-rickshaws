import { describe, expect, it } from 'vitest';
import {
  drawShopLightMap,
  getLightSpots,
  getSpotBrightness
} from '../client/world/shopLightMap.js';
import { SHOP_LIGHT } from '../shared/config.js';

const SIZE = { width: 80, depth: 80 };
const AREA = { x: -20, z: -20, width: 40, depth: 40 };
// Faces +z.
const SHOP = { x: 0, z: 0, yaw: 0, width: 4, power: 3, warmth: 1 };

describe('the light from shops', () => {
  const pixels = new Uint8Array(SIZE.width * SIZE.depth * 4);
  drawShopLightMap(pixels, [SHOP], AREA, SIZE);

  // What the map says about a place in the world.
  function read(x, z) {
    const at = (Math.floor((z + 20) * 2) * SIZE.width + Math.floor((x + 20) * 2)) * 4;
    const [alongX, alongZ, root, white] = pixels.slice(at, at + 4);
    return { alongX: alongX - 127.5, alongZ: alongZ - 127.5, root, white };
  }

  it('falls in front of the shop and not through its wall', () => {
    expect(read(0, 1).root).toBeGreaterThan(read(0, 4).root);
    expect(read(0, 4).root).toBeGreaterThan(0);
    expect(read(0, -2).root).toBe(0);
  });

  it('ends softly at its reach', () => {
    const [spot] = getLightSpots({ ...SHOP, width: 0 });
    expect(getSpotBrightness(spot, 0, SHOP_LIGHT.reach)).toBe(0);
    expect(getSpotBrightness(spot, 0, SHOP_LIGHT.reach - 0.2)).toBeLessThan(0.001);
  });

  it('points back to the shop and keeps the colour of its lamps', () => {
    expect(read(0, 4).alongZ).toBeLessThan(-20);
    expect(read(0, 4).white).toBe(0);
  });

  it('gives as much light however it is split', () => {
    const total = getLightSpots(SHOP).reduce((sum, { power }) => sum + power, 0);
    expect(total).toBeCloseTo(SHOP.power);
  });

  it('ignores what lies outside the map', () => {
    const empty = new Uint8Array(pixels.length);
    drawShopLightMap(empty, [{ ...SHOP, x: 500 }], AREA, SIZE);
    expect(Math.max(...empty.filter((_, i) => i % 4 === 2))).toBe(0);
  });
});
