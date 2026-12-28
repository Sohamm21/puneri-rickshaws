import { describe, expect, it } from 'vitest';
import { PASSENGERS } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { getKilometres } from '../shared/match/fares.js';
import { createRoadPath } from '../shared/street/roadPath.js';
import { createRoadGraph, listRoads } from '../shared/match/roadGraph.js';
import { createRouteFinder } from '../shared/match/routeFinder.js';
import { createWayFinder } from '../client/match/wayFinder.js';

const MAIN_ROAD = 0;
const map = loadMap();

const createRoad = (points) => ({ path: createRoadPath(points), kerbHalfWidth: 4 });

// A main road to the north with a loop on its right: out at 100 m, back at 400 m, with a short cut
// between its arms. A lane on the left is closed off, and one road is on its own.
const town = {
  road: createRoadPath([
    [0, 0],
    [0, -500]
  ]),
  lanes: [
    {
      ...createRoad([
        [0, -250],
        [-60, -250]
      ]),
      end: 40
    }
  ],
  network: {
    routes: [
      createRoad([
        [0, -100],
        [200, -100],
        [200, -400],
        [0, -400]
      ]),
      createRoad([
        [150, -100],
        [150, -400]
      ]),
      createRoad([
        [900, 0],
        [900, -100]
      ])
    ]
  }
};

// The corners that the legs of a route begin and end at, in whole metres.
const listCorners = ({ legs }) =>
  legs.map(({ path, from, to }) =>
    [from, to].map((along) => {
      const { x, z } = path.at(along);
      return [Math.round(x) + 0, Math.round(z) + 0];
    })
  );

describe('the route to a place', () => {
  const finder = createRouteFinder(town);
  const guide = finder.createGuide(MAIN_ROAD, 400);

  it('is straight on along the same road, both ways', () => {
    const up = finder.findRoute({ x: 2, z: -300 }, guide);
    expect(up.metres).toBeCloseTo(100);
    expect(listCorners(up)).toEqual([
      [
        [0, -300],
        [0, -400]
      ]
    ]);
    expect(finder.findRoute({ x: 2, z: -480 }, guide).metres).toBeCloseTo(80);
  });

  it('takes the shorter way round and the short cut', () => {
    const route = finder.findRoute({ x: 200, z: -120 }, guide);
    expect(route.metres).toBeCloseTo(480, 0);
    const before = finder.createGuide(MAIN_ROAD, 390);
    const cut = finder.findRoute({ x: 150, z: -300 }, before);
    expect(cut.metres).toBeCloseTo(260, 0);
    expect(listCorners(cut)).toEqual([
      [
        [150, -300],
        [150, -400]
      ],
      [
        [150, -400],
        [0, -400]
      ],
      [
        [0, -400],
        [0, -390]
      ]
    ]);
  });

  it('leads out of a closed lane', () => {
    const route = finder.findRoute({ x: -30, z: -250 }, guide);
    expect(route.metres).toBeCloseTo(180, 0);
  });

  it('starts at the nearest road for somebody beside it', () => {
    expect(finder.findRoute({ x: 30, z: -350 }, guide).metres).toBeCloseTo(50);
  });

  it('is null where no road leads there', () => {
    expect(finder.findRoute({ x: 900, z: -50 }, guide)).toBeNull();
  });
});

describe('the routes of the real map', () => {
  const roads = listRoads(map);
  const finder = createRouteFinder(map);

  it('lead to the main road from everywhere, without a jump', () => {
    const guide = finder.createGuide(MAIN_ROAD, 500);
    for (const { path, end } of roads) {
      for (let along = 0; along <= end; along += 20) {
        const { x, z } = path.at(along);
        const route = finder.findRoute({ x, z }, guide);
        let last = { x, z };
        for (const leg of route.legs) {
          const start = leg.path.at(leg.from);
          expect(Math.hypot(start.x - last.x, start.z - last.z)).toBeLessThan(12);
          last = leg.path.at(leg.to);
        }
        const straight = Math.hypot(last.x - x, last.z - z);
        expect(route.metres).toBeGreaterThan(straight - 15);
        expect(route.legs.at(-1).to).toBe(500);
      }
    }
  });

  it('stay on the main road between two places on it', () => {
    for (const to of [50, 400, 900]) {
      const guide = finder.createGuide(MAIN_ROAD, to);
      for (let from = map.road.start; from < map.road.end; from += 7) {
        const route = finder.findRoute(map.road.at(from, 3), guide);
        expect(route.legs).toHaveLength(1);
        expect(route.metres).toBeCloseTo(Math.abs(to - from), 0);
      }
    }
  });

  it('go through every junction of the routes', () => {
    const { nodes } = createRoadGraph(roads);
    const first = roads.length - map.network.routes.length;
    const numbers = new Map(map.network.routes.map(({ id }, i) => [id, first + i]));
    const joined = new Set(
      nodes.map(({ places }) =>
        places
          .map(({ road }) => road)
          .sort()
          .join()
      )
    );
    for (const { id, junctions } of map.network.routes) {
      for (const other of junctions.flatMap(({ others }) => others)) {
        expect(joined).toContain([numbers.get(id), numbers.get(other)].sort().join());
      }
    }
  });
});

describe('the way in a match', () => {
  const spots = findKerbSpots(map);
  const { findWay } = createWayFinder(map, spots);
  const [near, far] = [10, 40];

  it('is there only while somebody is on board, and leads to the drop-off', () => {
    expect(findWay(spots[near], null)).toBeNull();
    const way = findWay(spots[near], { to: far });
    expect(way).toMatchObject({ spot: spots[far], isThere: false });
    const metres = Math.abs(spots[far].distance - spots[near].distance);
    expect(way.kilometres).toBeCloseTo(getKilometres(metres), 1);
  });

  it('says when it is time to stop', () => {
    const { x, z } = spots[near];
    const away = { x, z: z + PASSENGERS.dropReach + 1 };
    expect(findWay(spots[near], { to: near }).isThere).toBe(true);
    expect(findWay(away, { to: near }).isThere).toBe(false);
  });
});
