import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { placeLandmarkSigns } from '../client/world/routes/landmarks.js';
import { planRouteBuildings } from '../client/world/routes/plots.js';
import { createRoadCheck } from '../client/world/routes/roadCheck.js';
import { FC_ROAD } from '../shared/maps/fcRoad/index.js';
import { createMap } from '../shared/street/createMap.js';
import { isInsideOutline, samplePlot } from '../shared/street/outlines.js';
import { isAtGate, traceGrounds } from '../shared/street/routeLandmarks.js';

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: () => () => gradient, set: () => true });
  return { getContext: () => context };
}

describe('the famous places along the routes', () => {
  // FC Road has none along its side roads now, so these stand in for those of any map.
  const LANDMARKS = [
    {
      name: 'College',
      marathi: 'महाविद्यालय',
      colour: '#5a3a22',
      side: 1,
      along: 35,
      gateWidth: 8,
      grounds: { from: 30, to: 40, depth: 6 }
    }
  ];
  const map = createMap({
    ...FC_ROAD,
    routes: FC_ROAD.routes.map((route) =>
      route.id === 'laneThree' ? { ...route, landmarks: LANDMARKS } : route
    )
  });
  const { routes } = map.network;
  const plans = planRouteBuildings(map);
  const places = routes.flatMap((route) =>
    (route.landmarks ?? []).map((landmark) => ({ route, landmark }))
  );

  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it('all stand behind a wall of their route', () => {
    expect(places).toHaveLength(LANDMARKS.length);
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

  it('each show their name', () => {
    const signs = placeLandmarkSigns(map, plans);
    expect(signs.map(({ name }) => name)).toEqual(
      places.map(({ landmark }) => landmark.name)
    );
  });
});
