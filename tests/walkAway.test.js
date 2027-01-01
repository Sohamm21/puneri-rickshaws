import { describe, expect, it } from 'vitest';
import {
  createWalkAway,
  findWayHome,
  findWayOff
} from '../client/world/passengers/walkAway.js';
import { PASSENGERS, PEOPLE } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots, MAIN_ROAD } from '../shared/match/kerbSpots.js';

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

describe('a passenger who gives up waiting', () => {
  const spots = findKerbSpots(map);
  const SIDES = [() => 0, () => 0.9];

  it('walks off from every place at the kerb, and never stands still', () => {
    for (const spot of spots) {
      for (const random of SIDES) {
        const walk = createWalkAway(findWayHome(map, spot, random), spot);
        let state = { ...spot, isLeaving: false };
        let time = 0;
        for (; time < 60 && !state.isLeaving; time += dt) state = walk.update(dt);
        expect(state.isLeaving).toBe(true);
        expect(Math.hypot(state.x - spot.x, state.z - spot.z)).toBeGreaterThan(8);
      }
    }
  });

  it('never goes through a hedge', () => {
    const { hedges } = map.layout;
    for (const spot of spots.filter(({ road }) => road === MAIN_ROAD)) {
      for (const random of SIDES) {
        const walk = createWalkAway(findWayHome(map, spot, random), spot);
        let state = { ...spot, isLeaving: false };
        for (let time = 0; time < 60 && !state.isLeaving; time += dt) {
          state = walk.update(dt);
          const { distance, offset } = map.road.nearest(state.x, state.z);
          const side = offset < 0 ? 'west' : 'east';
          const isInside =
            Math.abs(Math.abs(offset) - 6.9) < 0.15 &&
            hedges.some(
              (hedge) => hedge.side === side && Math.abs(hedge.distance - distance) < 1
            );
          expect(isInside, `${spot.side} ${spot.distance}`).toBe(false);
        }
      }
    }
  });
});
