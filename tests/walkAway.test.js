import { describe, expect, it } from 'vitest';
import { createWalkAway, findWayOff } from '../client/world/passengers/walkAway.js';
import { PASSENGERS, PEOPLE } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';

const map = loadMap();
const dt = 1 / 60;

describe('a passenger who walks away after a fall', () => {
  it.each([
    [120, -3],
    [260, 2],
    [400, 5.5],
    [520, -9]
  ])('reaches the footpath from %i m along and %f m across', (distance, offset) => {
    const from = map.road.at(distance, offset);
    const bike = map.road.at(distance + 1.5, offset);
    const walk = createWalkAway(findWayOff(map, from, bike), from);
    let state = { ...from, isLeaving: false };
    let time = 0;
    let nearest = Infinity;
    for (; time < 40 && !state.isLeaving; time += dt) {
      const next = walk.update(dt);
      expect(Math.hypot(next.x - state.x, next.z - state.z) / dt).toBeLessThan(1.5);
      nearest = Math.min(nearest, Math.hypot(next.x - bike.x, next.z - bike.z));
      state = next;
    }
    expect(state.isLeaving).toBe(true);
    expect(time).toBeLessThan(30);
    expect(nearest).toBeGreaterThan(1);
    const end = map.road.nearest(state.x, state.z);
    expect(Math.abs(end.offset)).toBeCloseTo(PEOPLE.northLane, 0);
    expect(Math.sign(end.offset)).toBe(Math.sign(offset));
    expect(Math.abs(end.distance - distance)).toBeGreaterThan(
      PASSENGERS.walkAway.along - 1
    );
  });

  it('stays on the footpath of a smaller road', () => {
    for (const { path, kerbHalfWidth } of map.network.routes) {
      for (const offset of [-2, 2]) {
        const from = path.at(path.length / 2, offset);
        const points = findWayOff(map, from, path.at(path.length / 2 + 1.5, offset));
        const last = points.at(-2);
        const end = path.nearest(last.x, last.z);
        expect(Math.sign(end.offset)).toBe(Math.sign(offset));
        expect(Math.abs(end.offset)).toBeCloseTo(kerbHalfWidth + 0.7, 1);
      }
    }
  });
});
