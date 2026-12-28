import { describe, expect, it } from 'vitest';
import { LITTER, STREET } from '../shared/config.js';
import { isCleanFront } from '../shared/street/cleanPlaces.js';
import { placeCornerStains } from '../shared/street/cornerStains.js';
import { loadMap } from '../shared/maps/index.js';
import { isInsideOutline } from '../shared/street/outlines.js';

describe('gutka on the corners of walls', () => {
  const map = loadMap();
  const stains = placeCornerStains(map, map.buildings);
  const { building } = LITTER.stains.corners;

  it('is there, and the same every time', () => {
    expect(stains.length).toBeGreaterThan(20);
    expect(placeCornerStains(map, map.buildings)).toEqual(stains);
  });

  it('is on the outside of a wall, close to its corner', () => {
    const corners = [
      ...map.buildings.flatMap(({ outline }) => outline),
      ...map.lanes.flatMap(({ edges }) => edges.flatMap((run) => [run[0], run.at(-1)]))
    ];
    for (const { x, z, yaw } of stains) {
      const front = [x + Math.sin(yaw) * 0.1, z + Math.cos(yaw) * 0.1];
      expect(
        map.buildings.some(({ outline }) => isInsideOutline(outline, ...front))
      ).toBe(false);
      const gap = Math.min(
        ...corners.map((corner) => Math.hypot(corner[0] - x, corner[1] - z))
      );
      expect(gap).toBeLessThan(building.widths[0]);
    }
  });

  it('leaves open shops alone', () => {
    const [{ x, z }] = stains;
    const left = placeCornerStains(map, map.buildings, [{ x, z, width: 3 }]);
    expect(left.length).toBeLessThan(stains.length);
    expect(left.some((stain) => stain.x === x && stain.z === z)).toBe(false);
  });

  it('stays away from places with a real name', () => {
    for (const { x, z } of stains) {
      const { distance, offset } = map.road.nearest(x, z);
      if (Math.abs(offset) > STREET.boundaryOffset + 6) continue;
      expect(isCleanFront(map.places, offset > 0 ? 'east' : 'west', distance)).toBe(
        false
      );
    }
  });
});
