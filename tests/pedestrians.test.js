import { describe, expect, it } from 'vitest';
import {
  createPedestrians,
  findWalkingPaths
} from '../client/world/street/pedestrians.js';
import { STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';

const FRAME = 1 / 30;

describe('pedestrians', () => {
  const { road, buildings, layout } = loadFcRoad();

  it('stay on their path, out of reach of rickshaws, for two minutes', () => {
    const { pedestrians, update, getPlacement } = createPedestrians(
      road,
      buildings,
      layout.openings
    );
    expect(pedestrians.length).toBeGreaterThan(50);
    for (let time = 0; time < 120; time += FRAME) update(FRAME);
    for (const pedestrian of pedestrians) {
      const { path, distance } = pedestrian;
      expect(distance).toBeGreaterThan(path.from - 1);
      expect(distance).toBeLessThan(path.to + 1);
      const { x, z } = getPlacement(pedestrian);
      expect(Math.abs(road.nearest(x, z).offset)).toBeGreaterThan(STREET.boundaryOffset);
    }
  });

  it('never walk through each other', () => {
    const { pedestrians, update, getPlacement } = createPedestrians(
      road,
      buildings,
      layout.openings
    );
    const bySide = Map.groupBy(pedestrians, ({ path }) => path);
    let closest = Infinity;
    for (let time = 0; time < 120; time += FRAME) {
      update(FRAME);
      for (const group of bySide.values()) {
        const places = group.map(getPlacement);
        places.forEach((one, i) => {
          for (const other of places.slice(i + 1))
            closest = Math.min(closest, Math.hypot(one.x - other.x, one.z - other.z));
        });
      }
    }
    expect(closest).toBeGreaterThan(0.5);
  });

  it('keep moving instead of all waiting for each other', () => {
    const { pedestrians, update } = createPedestrians(road, buildings, layout.openings);
    for (let time = 0; time < 120; time += FRAME) update(FRAME);
    const walkers = pedestrians.filter(({ isStanding }) => !isStanding);
    const moving = walkers.filter(({ currentSpeed }) => currentSpeed > 0.3);
    expect(moving.length / walkers.length).toBeGreaterThan(0.85);
  });

  it('turn round at the end of their path', () => {
    const { pedestrians, update } = createPedestrians(road, buildings, layout.openings);
    const walker = pedestrians.find(({ isStanding }) => !isStanding);
    Object.assign(walker, {
      distance: walker.path.to - 1,
      isHeadingNorth: true,
      turn: 0
    });
    for (let time = 0; time < 3; time += FRAME) update(FRAME);
    expect(walker.isHeadingNorth).toBe(false);
    expect(walker.turn).toBeCloseTo(Math.PI);
  });

  it('do not walk through buildings', () => {
    const wall = [
      [9.5, -40],
      [20, -40],
      [20, -60],
      [9.5, -60]
    ];
    const straightRoad = { at: (distance, offset) => ({ x: offset, z: -distance }) };
    const paths = findWalkingPaths(straightRoad, [{ outline: wall }], {
      west: [],
      east: []
    });
    const crossesWall = paths.some(
      ({ side, from, to }) => side === 'east' && from < 60 && to > 40
    );
    expect(crossesWall).toBe(false);
  });
});
