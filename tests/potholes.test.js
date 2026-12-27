import { describe, expect, it } from 'vitest';
import { POTHOLES, STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';
import { createPotholes, getPotholeDepth } from '../shared/map/potholes.js';
import { getCrossfall, getTarHeight } from '../shared/map/roadSurface.js';

const { road, crossings, potholes, surfaceHeightAt } = loadFcRoad();

describe('potholes', () => {
  it('are all along the road, but not at the start or on zebra crossings', () => {
    expect(potholes.length).toBeGreaterThan(40);
    for (const { distance, offset, halfWidth } of potholes) {
      expect(Math.abs(offset) + halfWidth).toBeLessThan(STREET.tar.edgeOffset);
      expect(Math.abs(distance - STREET.spawnDistance)).toBeGreaterThan(5);
      for (const crossing of crossings) {
        expect(Math.abs(distance - crossing)).toBeGreaterThan(3);
      }
    }
  });

  it('are the same for every player, and different with another seed', () => {
    expect(createPotholes(road, crossings)).toEqual(potholes);
    expect(createPotholes(road, crossings, 7)).not.toEqual(potholes);
  });

  it('are deepest in the middle and end at their edge', () => {
    const [pothole] = potholes;
    const depthAt = (along, across) => {
      const { x, z } = road.at(pothole.distance + along, pothole.offset + across);
      return getPotholeDepth([pothole], x, z);
    };
    expect(depthAt(0, 0)).toBe(pothole.depth);
    expect(depthAt(pothole.halfLength * 0.9, 0)).toBeGreaterThan(0);
    expect(depthAt(pothole.halfLength * 0.9, 0)).toBeLessThan(pothole.depth);
    expect(depthAt(pothole.halfLength * 1.1, 0)).toBe(0);
    expect(depthAt(0, pothole.halfWidth * 1.1)).toBe(0);
    expect(POTHOLES.halfLength[1]).toBeLessThan(POTHOLES.furthestReach);
  });
});

describe('the tar', () => {
  it('is highest in the middle and comes down to the parking strips', () => {
    expect(getTarHeight(0)).toBeGreaterThan(getTarHeight(3));
    expect(getTarHeight(3)).toBeGreaterThan(getTarHeight(4.6));
    expect(getTarHeight(-3)).toBe(getTarHeight(3));
    expect(getTarHeight(5.4)).toBe(0);
  });

  it('leans vehicles away from the middle', () => {
    expect(getCrossfall(surfaceHeightAt, road.at(300, 3), 0.6)).toBeLessThan(-0.005);
    expect(getCrossfall(surfaceHeightAt, road.at(300, -3), 0.6)).toBeGreaterThan(0.005);
  });
});
