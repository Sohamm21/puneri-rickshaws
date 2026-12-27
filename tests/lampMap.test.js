import { describe, expect, it } from 'vitest';
import { drawLampMap, LAMP_MAP } from '../client/world/lampMap.js';

const HEIGHT = 7;

describe('the map of the lamplight', () => {
  const heads = [
    { x: 0, z: 0 },
    { x: 10, z: -100 }
  ];
  const pixels = new Uint8Array(LAMP_MAP.width * LAMP_MAP.depth * 4);
  const area = drawLampMap(pixels, heads, HEIGHT);

  // What the map says about a place in the world.
  function read(x, z) {
    const column = Math.floor(((x - area.x) / area.width) * LAMP_MAP.width);
    const row = Math.floor(((z - area.z) / area.depth) * LAMP_MAP.depth);
    const [alongX, alongZ, brightness] = pixels.slice(
      (row * LAMP_MAP.width + column) * 4
    );
    return { alongX: alongX - 127.5, alongZ: alongZ - 127.5, brightness };
  }

  it('is brightest below a lamp and dark between lamps', () => {
    expect(read(0, 0).brightness).toBeGreaterThan(250);
    expect(read(5, 0).brightness).toBeLessThan(read(2, 0).brightness);
    expect(read(5, -50).brightness).toBe(0);
  });

  it('points towards the lamp', () => {
    expect(read(-6, 0).alongX).toBeGreaterThan(20);
    expect(read(6, 0).alongX).toBeLessThan(-20);
    expect(read(10, -94).alongZ).toBeLessThan(-20);
  });
});
