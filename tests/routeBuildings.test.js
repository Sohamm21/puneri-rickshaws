import { describe, expect, it } from 'vitest';
import { findBehindWall, planRouteBuildings } from '../client/world/routes/plots.js';
import { getCharacter } from '../client/world/routes/characters.js';
import { createOutlineIndex } from '../client/world/routes/outlineIndex.js';
import { createRoadCheck } from '../client/world/routes/roadCheck.js';
import { placeRouteShops } from '../client/world/routes/shops.js';
import { loadMap } from '../shared/maps/index.js';
import { isInsideOutline } from '../shared/street/outlines.js';

describe('the buildings along the routes', () => {
  const map = loadMap();
  const { routes } = map.network;
  const plans = planRouteBuildings(map);
  const index = createOutlineIndex();
  plans.forEach(index.add);
  const isBuilt = ({ x, z }) =>
    index.near(x, z, 1).some(({ outline }) => isInsideOutline(outline, x, z));

  it('stand on no road', () => {
    const roads = [{ path: map.road, halfWidth: 9.2 }, ...map.lanes, ...routes];
    for (const { path, halfWidth } of roads) {
      for (let along = 0; along <= path.length; along += 1) {
        for (const share of [-0.95, -0.5, 0, 0.5, 0.95]) {
          expect(isBuilt(path.at(along, share * halfWidth))).toBe(false);
        }
      }
    }
  });

  it('leave little open land behind the walls, except in a park', () => {
    map.buildings.forEach(index.add);
    let [seen, all] = [0, 0];
    for (const route of routes) {
      for (const { side, from, to } of route.walls) {
        for (let along = from; along < to; along += 2) {
          if (!getCharacter(route, side, along).plot) continue;
          all++;
          if (findBehindWall(index, route, side, along, 25)) seen++;
        }
      }
    }
    expect(seen / all).toBeGreaterThan(0.8);
  });

  it('have shops that face their road and stand beside it', () => {
    const isRoadNear = createRoadCheck(map);
    const shops = placeRouteShops(map, plans);
    expect(
      shops.filter(({ route }) => route.id === 'agarkarRoad').length
    ).toBeGreaterThan(12);
    for (const { x, z, yaw, along, route } of shops) {
      const middle = route.path.at(along);
      const facing = Math.sin(yaw) * (middle.x - x) + Math.cos(yaw) * (middle.z - z);
      expect(facing).toBeGreaterThan(0);
      expect(isRoadNear(x, z, 0)).toBe(false);
    }
  });
});
