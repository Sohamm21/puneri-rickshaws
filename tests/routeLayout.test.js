import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRouteFurniture } from '../client/world/routes/furniture.js';
import { placeBigBoards } from '../client/world/routes/bigBoards.js';
import { placeNameBoards } from '../client/world/routes/nameBoards.js';
import { ROUTE_LAYOUT, STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { CAR_FOOTPRINT } from '../shared/street/carParking.js';
import { isNearLane } from '../shared/street/lanes.js';
import { SCOOTER_FOOTPRINT } from '../shared/street/scooterParking.js';
import { TREE_TRUNK_RADIUS } from '../shared/street/streetLayout.js';

const MOST_PARKED = { scooters: 220, cars: 60 };

// The corners of a parked vehicle on the ground.
function getCorners({ x, z, yaw }, { halfWidth, halfLength }) {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  return [-1, 1].flatMap((across) =>
    [-1, 1].map((along) => ({
      x: x + cos * across * halfWidth + sin * along * halfLength,
      z: z - sin * across * halfWidth + cos * along * halfLength
    }))
  );
}

describe('what stands beside the roads around the main road', () => {
  const map = loadMap();
  const { routes } = map.network;
  const findRoute = (id) => routes.find((route) => route.id === id);
  const onRoutes = Object.fromEntries(
    ['trees', 'lamps', 'parkedScooters', 'parkedCars'].map((kind) => [
      kind,
      map.layout[kind].filter(({ routeId }) => routeId)
    ])
  );
  const vehicles = [
    ...onRoutes.parkedScooters.map((place) => ({ ...place, size: SCOOTER_FOOTPRINT })),
    ...onRoutes.parkedCars.map((place) => ({ ...place, size: CAR_FOOTPRINT }))
  ];

  it('stands on the footpath of its own road', () => {
    expect(onRoutes.trees.length).toBeGreaterThan(200);
    expect(onRoutes.lamps.length).toBeGreaterThan(150);
    for (const { x, z, routeId, scale = 0 } of [...onRoutes.trees, ...onRoutes.lamps]) {
      const { path, kerbHalfWidth, halfWidth } = findRoute(routeId);
      const outward = Math.abs(path.nearest(x, z).offset);
      expect(outward - scale * TREE_TRUNK_RADIUS).toBeGreaterThan(kerbHalfWidth);
      expect(outward).toBeLessThan(halfWidth);
    }
  });

  it('keeps every junction free', () => {
    const { trees, lamps } = onRoutes;
    for (const { x, z, routeId } of [...trees, ...lamps, ...vehicles]) {
      const { distance, offset } = map.road.nearest(x, z);
      const isOnMain =
        distance > 0 &&
        distance < map.road.length &&
        Math.abs(offset) < STREET.boundaryOffset;
      expect(isOnMain || isNearLane(map.lanes, x, z, 0)).toBe(false);
      for (const { id, path, halfWidth } of routes) {
        const place = path.nearest(x, z);
        const isPast = place.distance <= 0 || place.distance >= path.length;
        if (id === routeId || isPast) continue;
        expect(Math.abs(place.offset), `${routeId} on ${id}`).toBeGreaterThan(halfWidth);
      }
    }
  });

  it('leaves enough room to drive past the parked vehicles everywhere', () => {
    const { freeWidth } = ROUTE_LAYOUT.parking;
    for (const { id, path, kerbHalfWidth } of routes) {
      // What is free on the left and on the right of the middle at every metre.
      const free = Array.from({ length: Math.ceil(path.length) + 1 }, () => [
        kerbHalfWidth,
        kerbHalfWidth
      ]);
      for (const { size, ...vehicle } of vehicles.filter((one) => one.routeId === id)) {
        const corners = getCorners(vehicle, size).map(({ x, z }) => path.nearest(x, z));
        const side = corners[0].offset < 0 ? 0 : 1;
        const inner = Math.min(...corners.map(({ offset }) => Math.abs(offset)));
        const along = corners.map(({ distance }) => distance);
        for (let i = Math.floor(Math.min(...along)); i <= Math.max(...along); i++) {
          free[i][side] = Math.min(free[i][side], inner);
        }
        // Handlebars and bumpers may hang over the kerb, but nothing stands on the footpath.
        expect(Math.abs(path.nearest(vehicle.x, vehicle.z).offset)).toBeLessThan(
          kerbHalfWidth - 0.6
        );
      }
      for (const [left, right] of free) {
        expect(left + right, id).toBeGreaterThanOrEqual(freeWidth);
      }
    }
  });

  it('has no more vehicles than the physics can carry', () => {
    expect(onRoutes.parkedScooters.length).toBeLessThanOrEqual(MOST_PARKED.scooters);
    expect(onRoutes.parkedCars.length).toBeLessThanOrEqual(MOST_PARKED.cars);
  });

  describe('its boards', () => {
    const context = new Proxy({}, { get: () => () => ({}), set: () => true });
    beforeAll(() =>
      vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
    );
    afterAll(() => vi.unstubAllGlobals());

    it('name every road that has a name, in both languages, and never stand on tar', () => {
      const boards = placeNameBoards(map);
      for (const { name, marathi } of routes.filter((route) => route.name)) {
        const own = boards.filter((board) => board.name === name);
        expect(own.length, name).toBeGreaterThan(1);
        expect(own[0].marathi).toBe(marathi);
      }
      for (const { x, z, name } of boards) {
        expect(map.surfaceHeightAt(x, z), name).toBe(STREET.footpathHeight);
      }
      expect(placeBigBoards(map)).toHaveLength(4);
    });

    it('are drawn with the poles', () => {
      expect(createRouteFurniture(map).children.length).toBe(4);
    });
  });
});
