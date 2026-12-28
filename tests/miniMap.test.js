import { describe, expect, it } from 'vitest';
import {
  createMapView,
  createWholeView,
  findNorth,
  isOnMap,
  stickToEdge
} from '../client/ui/miniMapMath.js';

const RADIUS = 85;

describe('mini map', () => {
  // A yaw of 0 looks north, which is towards smaller z, and a quarter turn to the left looks west.
  it.each([
    ['north', 0, { x: 300, z: -460 }, { x: 340, z: -400 }],
    ['west', Math.PI / 2, { x: 240, z: -400 }, { x: 300, z: -440 }]
  ])('shows what is ahead above the arrow when driving %s', (_, yaw, ahead, right) => {
    const { player, toMap } = createMapView({ x: 300, z: -400, yaw }, RADIUS);
    expect(player.y).toBeGreaterThan(0);
    expect(toMap(ahead).x).toBeCloseTo(player.x);
    expect(toMap(ahead).y).toBeLessThan(player.y - 10);
    expect(toMap(right).x).toBeGreaterThan(player.x + 10);
    expect(toMap(right).y).toBeCloseTo(player.y);
  });

  it('draws the roads where it puts the signs', () => {
    const { matrix, toMap } = createMapView({ x: 12, z: -70, yaw: 0.7 }, RADIUS);
    const [a, b, c, d, e, f] = matrix;
    const [x, z] = [40, -110];
    expect(a * x + c * z + e).toBeCloseTo(toMap({ x, z }).x);
    expect(b * x + d * z + f).toBeCloseTo(toMap({ x, z }).y);
  });

  it('leaves near places alone and keeps far ones at the edge, in their direction', () => {
    const player = { x: 0, y: 30 };
    expect(stickToEdge({ x: 20, y: -10 }, player, 76)).toEqual({ x: 20, y: -10 });
    for (const far of [
      { x: 400, y: -900 },
      { x: -300, y: 30 },
      { x: 5, y: 700 }
    ]) {
      const { x, y } = stickToEdge(far, player, 76);
      expect(Math.hypot(x, y)).toBeCloseTo(76);
      expect(Math.atan2(y - player.y, x)).toBeCloseTo(
        Math.atan2(far.y - player.y, far.x)
      );
    }
  });

  it('knows which places are on it', () => {
    expect(isOnMap({ x: 40, y: -60 }, 76)).toBe(true);
    expect(isOnMap({ x: 60, y: -60 }, 76)).toBe(false);
  });

  it('puts north on the right when driving west', () => {
    expect(findNorth({ yaw: 0 }, 76).y).toBeCloseTo(-76);
    expect(findNorth({ yaw: Math.PI / 2 }, 76).x).toBeCloseTo(76);
  });
});

describe('the full map', () => {
  const bounds = { minX: -200, maxX: 200, minZ: -800, maxZ: -100 };

  it('has every road on it, with north up', () => {
    const { player, toMap } = createWholeView({ x: 0, z: -450 }, bounds, 300, 40);
    expect(player.x).toBeCloseTo(0);
    expect(player.y).toBeCloseTo(0);
    expect(toMap({ x: 0, z: -800 }).y).toBeCloseTo(-260);
    expect(toMap({ x: 200, z: -100 }).y).toBeCloseTo(260);
    expect(toMap({ x: 200, z: -100 }).x).toBeLessThan(260);
  });
});
