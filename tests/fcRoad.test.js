import { describe, expect, it } from 'vitest';
import { STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';
import { SHOPS } from '../shared/map/fcRoadPlaces.js';
import { createRoadPath } from '../shared/map/roadPath.js';
import { invertRanges } from '../shared/map/streetLayout.js';

describe('road path', () => {
  const road = createRoadPath([
    [0, 0],
    [0, -100]
  ]);

  it('puts positive offsets on the right when heading north', () => {
    expect(road.at(50, 5)).toMatchObject({ x: 5, z: -50 });
    expect(road.at(50, 0).yaw).toBeCloseTo(0);
  });

  it('finds the nearest distance and side', () => {
    expect(road.nearest(-3, -20)).toEqual({ distance: 20, offset: -3 });
  });

  it('continues straight past the end', () => {
    expect(road.at(110).z).toBeCloseTo(-110);
  });
});

describe('FC Road', () => {
  const map = loadFcRoad();

  it('is about 950 metres long and heads north', () => {
    expect(map.road.length).toBeGreaterThan(900);
    expect(map.road.length).toBeLessThan(1000);
    expect(map.road.at(map.road.length).z).toBeLessThan(-900);
  });

  it('converts to road position and back all along the bends', () => {
    for (let distance = 20; distance < 930; distance += 7) {
      const { x, z } = map.road.at(distance, 6);
      const found = map.road.nearest(x, z);
      expect(Math.abs(found.distance - distance)).toBeLessThan(1.5);
      expect(found.offset).toBeCloseTo(6, 0);
    }
  });

  it('is identical every time it loads', () => {
    expect(loadFcRoad().layout).toEqual(map.layout);
  });

  it('keeps the middle of the road free of obstacles', () => {
    const obstacles = Object.entries(map.layout)
      .filter(([name]) => !['openings', 'mouths', 'kerbOpenings'].includes(name))
      .flatMap(([, items]) => items);
    for (const { x, z } of obstacles) {
      expect(Math.abs(map.road.nearest(x, z).offset)).toBeGreaterThan(4);
    }
  });

  it('raises the footpaths and the tar, but not parking strips or side streets', () => {
    const heightAt = (distance, offset) => {
      const { x, z } = map.road.at(distance, offset);
      return map.surfaceHeightAt(x, z);
    };
    expect(heightAt(300, 0)).toBeCloseTo(STREET.tar.middleHeight);
    expect(heightAt(300, 4.4)).toBeLessThan(STREET.tar.middleHeight);
    expect(heightAt(300, 5.4)).toBe(0);
    expect(heightAt(300, 7)).toBe(STREET.footpathHeight);
    expect(heightAt(369, -7)).toBe(0);
  });

  it('gives neighbouring shops room for their signs', () => {
    for (const side of ['east', 'west']) {
      const distances = SHOPS.filter((shop) => shop.side === side).map((s) => s.distance);
      distances.slice(1).forEach((distance, i) => {
        expect(distance - distances[i]).toBeGreaterThanOrEqual(6);
      });
    }
  });
});

describe('ranges', () => {
  it('finds the gaps between ranges', () => {
    const ranges = [
      { from: 2, to: 4 },
      { from: 6, to: 12 }
    ];
    expect(invertRanges(ranges, 0, 10)).toEqual([
      { from: 0, to: 2 },
      { from: 4, to: 6 }
    ]);
  });

  it('ignores ranges beyond the end', () => {
    const ranges = [
      { from: 9, to: 14 },
      { from: 20, to: 25 }
    ];
    expect(invertRanges(ranges, 0, 10)).toEqual([{ from: 0, to: 9 }]);
  });
});
