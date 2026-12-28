import { describe, expect, it } from 'vitest';
import { loadMap } from '../shared/maps/index.js';
import { placeLanePati } from '../shared/maps/fcRoad/lanePati.js';
import { isNearLane } from '../shared/street/lanes.js';
import { isInsideOutline } from '../shared/street/outlines.js';

describe('the pati of the lane that is not an airport', () => {
  const map = loadMap();
  const { x, z, yaw } = placeLanePati(map);

  it('stands behind the wall, in nobody’s way and in no building', () => {
    expect(isNearLane(map.lanes, x, z, 0)).toBe(false);
    expect(map.buildings.some(({ outline }) => isInsideOutline(outline, x, z))).toBe(
      false
    );
  });

  it('faces drivers who come up FC Road', () => {
    const { distance } = map.road.nearest(x, z);
    const driver = map.road.at(distance - 20);
    const towards = Math.atan2(driver.x - x, driver.z - z);
    expect(Math.cos(towards - yaw)).toBeGreaterThan(0.9);
  });
});
