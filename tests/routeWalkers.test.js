import { describe, expect, it } from 'vitest';
import { createRouteWalkers } from '../client/world/routes/walkers.js';
import { PEOPLE, STREET } from '../shared/config.js';
import { FC_ROAD } from '../shared/maps/fcRoad/index.js';
import { createMap } from '../shared/street/createMap.js';
import { TREE_TRUNK_RADIUS } from '../shared/street/streetLayout.js';

const FRAME = 1 / 30;

describe('people on the footpaths of the routes', () => {
  // With many people everywhere, to have enough of them on the short lanes.
  const map = createMap({
    ...FC_ROAD,
    routes: FC_ROAD.routes.map((route) => ({
      ...route,
      things: { people: { busyness: 'busy' } }
    }))
  });
  const { routes } = map.network;
  const create = (options) => createRouteWalkers(map, options);

  // Moves everybody on while a viewer without a rickshaw stays at one place.
  function run(people, place, seconds, onFrame = () => {}) {
    for (let time = 0; time < seconds; time += FRAME) {
      people.update({ ...place, speed: 0 }, FRAME);
      onFrame();
    }
  }

  // A rickshaw on a footpath that drives at a walker from `gap` metres behind them.
  function aimAt({ footpath, distance, offset }, gap, speed) {
    const { path, side } = footpath;
    return { ...path.at(distance - gap, side * offset), speed };
  }

  // Somebody who walks away from the ends of a footpath.
  function findWalker(people) {
    return people.walkers.find(
      ({ footpath: { from, to }, distance, isStanding }) =>
        !isStanding && distance > from + 3 && distance < to - 3
    );
  }

  it.each(routes.map((route) => [route.id, route]))(
    'stay on the footpath and apart along %s',
    (id, { path }) => {
      const people = create();
      expect(people.walkers.some(({ footpath }) => footpath.routeId === id)).toBe(true);
      // Above the middle of the road, where the viewer's own rickshaw pushes nobody.
      const middle = path.at(path.length / 2);
      let closest = Infinity;
      run(people, middle, 60, () => {
        for (const { near } of new Set(people.near.map(({ footpath }) => footpath))) {
          near.forEach((one, i) => {
            for (const { place } of near.slice(i + 1)) {
              const gap = Math.hypot(one.place.x - place.x, one.place.z - place.z);
              closest = Math.min(closest, gap);
            }
          });
        }
      });
      expect(closest).toBeGreaterThan(0.45);
      for (const { place, footpath } of people.walkers) {
        if (footpath.routeId !== id) continue;
        expect(map.surfaceHeightAt(place.x, place.z)).toBe(STREET.footpathHeight);
        const inTree = map.layout.trees.some(
          ({ x, z, scale }) =>
            Math.hypot(x - place.x, z - place.z) < TREE_TRUNK_RADIUS * scale
        );
        expect(inTree).toBe(false);
      }
    }
  );

  it('keep walking instead of all waiting for each other at the trees', () => {
    const people = create();
    const { path } = routes.find(({ id }) => id === 'laneThree');
    const middle = path.at(path.length / 2);
    run(people, middle, FRAME);
    const countAtFirst = people.near.length;
    run(people, middle, 180);
    // Nor do they all wander off for good.
    expect(people.near.length).toBeGreaterThan(countAtFirst * 0.8);
    const strolling = people.near.filter(({ isStanding }) => !isStanding);
    const moving = strolling.filter(({ velocity }) => Math.abs(velocity.along) > 0.3);
    expect(moving.length / strolling.length).toBeGreaterThan(0.7);
  });

  it('do not move while they are far away', () => {
    const people = create();
    const viewer = routes[0].path.at(0);
    const isFar = ({ place }) =>
      Math.hypot(place.x - viewer.x, place.z - viewer.z) > PEOPLE.viewDistance + 20;
    const before = people.walkers.filter(isFar).map((walker) => [walker, walker.place]);
    expect(before.length).toBeGreaterThan(0);
    run(people, viewer, 2);
    expect(before.every(([walker, place]) => walker.place === place)).toBe(true);
    expect(people.near.length).toBeGreaterThan(0);
  });

  it('are knocked over at speed, lie on the ground and stay down', () => {
    const hit = [];
    const people = create({ onKnockdown: (walker) => hit.push(walker) });
    const walker = findWalker(people);
    people.update(aimAt(walker, 0.5, 9), FRAME);
    expect(hit).toContain(walker);
    run(people, aimAt(walker, 30, 0), 3);
    expect(walker.fall.lean).toBeCloseTo(Math.PI / 2);
    expect(people.getPeopleOnRoad().length).toBe(hit.length);
  });

  it('get out of the way of a horn more often than without', () => {
    const countHits = (isHonking) => {
      let hits = 0;
      const people = create({ onKnockdown: () => hits++ });
      const chosen = people.walkers.filter(
        ({ footpath: { from, to }, distance }) =>
          distance > from + 18 && distance < to - 10
      );
      for (const walker of chosen.slice(0, 40)) {
        if (walker.fall) continue;
        const { footpath, distance, offset } = walker;
        const start = distance - 16;
        for (let time = 0; time < 2; time += FRAME) {
          const place = footpath.path.at(start + time * 8, footpath.side * offset);
          people.update({ ...place, speed: 8 }, FRAME);
          if (isHonking && time < FRAME * 2) people.honk({ ...place, speed: 8 });
        }
      }
      return hits;
    };
    const [silent, honked] = [countHits(false), countHits(true)];
    expect(silent).toBeGreaterThan(3);
    expect(honked).toBeLessThan(silent);
  });
});
