import { describe, expect, it } from 'vitest';
import { POTHOLES, STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { createPotholes, getPotholeDepth } from '../shared/street/potholes.js';
import { getEdgeDistance } from '../shared/street/potholeShape.js';
import { getCrossfall, getTarHeight } from '../shared/street/roadSurface.js';

const { road, crossings, speedBreakers, potholes, surfaceHeightAt } = loadMap();

describe('potholes', () => {
  it('are all along the road, but not at the start or on zebra crossings', () => {
    expect(potholes.length).toBeGreaterThanOrEqual(18);
    expect(potholes.length).toBeLessThanOrEqual(32);
    for (const { distance, offset, halfWidth } of potholes) {
      expect(Math.abs(offset) + halfWidth).toBeLessThan(STREET.tar.edgeOffset);
      expect(Math.abs(distance - road.spawn)).toBeGreaterThan(5);
      for (const crossing of crossings) {
        expect(Math.abs(distance - crossing)).toBeGreaterThan(3);
      }
    }
  });

  it('are spread evenly, without a long empty stretch or a cluster', () => {
    const distances = potholes.map(({ distance }) => distance);
    const places = [road.start, ...distances, road.end].sort((a, b) => a - b);
    for (let i = 1; i < places.length; i++) {
      expect(places[i] - places[i - 1]).toBeLessThan(65);
    }
    for (const distance of distances) {
      const near = distances.filter((other) => Math.abs(other - distance) < 15);
      expect(near.length).toBeLessThanOrEqual(2);
    }
  });

  it('are the same for every player, and different with another seed', () => {
    expect(createPotholes(road, crossings, speedBreakers)).toEqual(potholes);
    expect(createPotholes(road, crossings, speedBreakers, 7)).not.toEqual(potholes);
  });

  it('keep their depth, break off steeply and end at their edge', () => {
    for (const pothole of potholes) {
      const cos = Math.cos(pothole.yaw);
      const sin = Math.sin(pothole.yaw);
      let deepest = 0;
      for (let right = -1.8; right <= 1.8; right += 0.05) {
        for (let back = -1.8; back <= 1.8; back += 0.05) {
          const edge = getEdgeDistance(pothole.form, right, back);
          const x = pothole.x + right * cos + back * sin;
          const z = pothole.z - right * sin + back * cos;
          const depth = getPotholeDepth([pothole], x, z);
          deepest = Math.max(deepest, depth);
          if (edge <= 0) expect(depth).toBe(0);
          if (edge > POTHOLES.lipLength) {
            expect(depth).toBeGreaterThanOrEqual(pothole.form.layer - 1e-9);
          }
        }
      }
      expect(deepest).toBeLessThanOrEqual(pothole.depth);
      expect(deepest).toBeGreaterThan(pothole.depth * 0.9);
    }
  });

  it('are not all alike', () => {
    const kinds = new Set(potholes.map(({ form }) => form.kind));
    expect([...kinds].sort()).toEqual(['joined', 'patched', 'shallow', 'single']);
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
