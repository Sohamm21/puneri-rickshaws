import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getMapModels } from '../client/maps/index.js';
import {
  createRouteLandmarks,
  placeLandmarkSigns
} from '../client/world/routes/landmarks.js';
import { planRouteBuildings } from '../client/world/routes/plots.js';
import { createRoadCheck } from '../client/world/routes/roadCheck.js';
import { loadMap } from '../shared/maps/index.js';
import { ROUTE_LANDMARKS } from '../shared/maps/fcRoad/routePlaces.js';
import { isInsideOutline, samplePlot } from '../shared/street/outlines.js';
import { isAtGate, traceGrounds } from '../shared/street/routeLandmarks.js';
import { Box3 } from 'three';

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: () => () => gradient, set: () => true });
  return { getContext: () => context };
}

describe('the famous places along the routes', () => {
  const map = loadMap();
  const { routes } = map.network;
  const plans = planRouteBuildings(map);
  const places = routes.flatMap((route) =>
    (route.landmarks ?? []).map((landmark) => ({ route, landmark }))
  );

  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it('all stand behind a wall of their route', () => {
    expect(places).toHaveLength(Object.values(ROUTE_LANDMARKS).flat().length);
    for (const { route, landmark } of places) {
      const { side, along, gateWidth = 0 } = landmark;
      const isAtWall = route.walls.some(
        (wall) =>
          wall.side === side &&
          along - gateWidth / 2 > wall.from &&
          along + gateWidth / 2 < wall.to
      );
      expect(isAtWall).toBe(true);
    }
  });

  it('have grounds without buildings or roads', () => {
    const isRoadNear = createRoadCheck(map);
    for (const outline of routes.flatMap(traceGrounds)) {
      for (const [x, z] of samplePlot(outline, 25)) {
        // The front edge is straight, and the wall that it lies on can bend a little.
        expect(isRoadNear(x, z, -1)).toBe(false);
        expect(plans.some((plan) => isInsideOutline(plan.outline, x, z))).toBe(false);
      }
    }
  });

  it('have no tree in front of their gates', () => {
    for (const route of routes) {
      for (const { x, z } of map.layout.trees.filter((t) => t.routeId === route.id)) {
        const { distance, offset } = route.path.nearest(x, z);
        expect(isAtGate(route, Math.sign(offset), distance)).toBe(false);
      }
    }
  });

  it('each show their name, and have a model if they need one', () => {
    const signs = placeLandmarkSigns(map, plans);
    expect(signs.map(({ name }) => name)).toEqual(
      places.map(({ landmark }) => landmark.name)
    );
    const { routeLandmarks } = getMapModels(map.id);
    for (const { landmark } of places) {
      if (landmark.hasOwnBuilding) expect(routeLandmarks).toHaveProperty([landmark.name]);
    }
  });

  it('are modelled within their own grounds', () => {
    const { routeLandmarks } = getMapModels(map.id);
    for (const { landmark } of places.filter((place) => place.landmark.hasOwnBuilding)) {
      const { side, along, grounds } = landmark;
      const { min, max } = new Box3().setFromObject(
        routeLandmarks[landmark.name].create()
      );
      // Somebody who looks at a place on the left has the end of the road on the right.
      const ends = [min.x, max.x].map((x) => along - side * x).sort((a, b) => a - b);
      expect(ends[0]).toBeGreaterThan(grounds.from);
      expect(ends[1]).toBeLessThan(grounds.to);
      expect(-min.z).toBeLessThan(grounds.depth);
      expect(max.z).toBeLessThan(0.45);
    }
    expect(createRouteLandmarks(map, plans).children.length).toBeGreaterThan(5);
  });
});
