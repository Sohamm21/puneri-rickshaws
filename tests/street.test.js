import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createStreet } from '../client/world/street/index.js';
import {
  findFrontage,
  placeFamousShops,
  placeOrdinaryShops
} from '../client/world/street/frontages.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';

const MAX_TRIANGLES = 400_000;

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: () => () => gradient, set: () => true });
  return { getContext: () => context };
}

function countTriangles(group) {
  let triangles = 0;
  group.traverse(({ isMesh, geometry, count = 1 }) => {
    if (!isMesh) return;
    const corners = geometry.index?.count ?? geometry.attributes.position.count;
    triangles += (corners / 3) * count;
  });
  return triangles;
}

describe('street', () => {
  const map = loadFcRoad();

  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it('builds the whole street within the triangle budget for phones', () => {
    const street = createStreet(map);
    street.update(map.road.at(400), 0.1);
    const triangles = countTriangles(street.group);
    expect(triangles).toBeGreaterThan(10_000);
    expect(triangles).toBeLessThan(MAX_TRIANGLES);
  });

  it('turns every shop to face the road, outside the drivable area', () => {
    const famous = placeFamousShops(map.buildings, map.road);
    const ordinary = placeOrdinaryShops(
      map.buildings,
      map.road,
      map.layout.openings,
      famous
    );
    expect(ordinary.length).toBeGreaterThan(40);
    for (const { x, z, yaw, distance } of [...famous, ...ordinary]) {
      const centre = map.road.at(distance);
      const facing = Math.sin(yaw) * (centre.x - x) + Math.cos(yaw) * (centre.z - z);
      expect(facing).toBeGreaterThan(0);
      expect(Math.abs(map.road.nearest(x, z).offset)).toBeGreaterThan(9);
    }
  });

  it('finds the nearest wall beside the road', () => {
    const outline = [
      [12, -20],
      [20, -20],
      [20, -40],
      [12, -40]
    ];
    const road = { at: (distance, offset) => ({ x: offset, z: -distance }) };
    const frontage = findFrontage([{ outline }], road, 'east', 30);
    expect(frontage.along).toBeCloseTo(3);
    expect(findFrontage([{ outline }], road, 'west', 30)).toBeNull();
  });
});
