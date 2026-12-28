import RAPIER from '@dimforge/rapier3d-compat';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getMapModels } from '../client/maps/index.js';
import { addStreetColliders } from '../client/world/streetColliders.js';
import { createStreet } from '../client/world/street/index.js';
import { DEFAULT_MAP_ID, loadMap, MAPS } from '../shared/maps/index.js';
import { createMap } from '../shared/street/createMap.js';
import { placeGarbage } from '../shared/street/garbage.js';
import { createTraffic } from '../shared/traffic/traffic.js';

// The least that a map can say about itself: a bent road with one lane, and nothing famous.
const PLAIN_MAP = {
  id: 'plain',
  name: 'Plain Road',
  start: 10,
  end: 280,
  spawn: 30,
  data: {
    centreline: [
      [0, 0],
      [10, -150],
      [0, -300]
    ],
    buildings: [],
    sideStreets: [
      {
        name: null,
        distance: 100,
        side: 'east',
        path: [
          [6.7, -100],
          [90, -104]
        ]
      }
    ],
    crossings: [200]
  }
};

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, { get: () => () => gradient, set: () => true });
  return { getContext: () => context };
}

describe('maps', () => {
  it('start with FC Road', () => {
    expect(DEFAULT_MAP_ID).toBe('fcRoad');
    expect(loadMap()).toMatchObject({ id: 'fcRoad', name: 'FC Road' });
    expect(() => loadMap('mumbai')).toThrow('mumbai');
  });

  it.each(Object.keys(MAPS))('%s has a model for each place that needs one', (id) => {
    const { places } = loadMap(id);
    const { landmarks, gates } = getMapModels(id);
    for (const { name, hasOwnBuilding } of places.shops) {
      if (hasOwnBuilding) expect(landmarks).toHaveProperty([name]);
    }
    for (const { name, hasArch } of places.campuses) {
      if (hasArch) expect(gates).toHaveProperty([name]);
    }
  });
});

describe('a new map that names no places', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  const map = createMap(PLAIN_MAP);

  it('gets a whole street, without anything from FC Road', async () => {
    expect(map.lanes).toHaveLength(1);
    expect(map.layout.trees.length).toBeGreaterThan(5);
    expect(map.layout.signals).toEqual([]);
    expect(map.speedBreakers).toEqual([]);
    expect(placeGarbage(map).wall).toBeNull();
    const street = await createStreet(map);
    street.update(map.road.at(map.road.spawn), 0.1);
    expect(street.group.children.length).toBeGreaterThan(10);

    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    expect(() => addStreetColliders(world, map)).not.toThrow();
    world.free();
  });

  it('has traffic that stays on its own road', () => {
    const traffic = createTraffic(map.road);
    for (let time = 0; time < 30; time += 1 / 30) traffic.update(1 / 30);
    for (const { distance } of traffic.vehicles) {
      expect(distance).toBeGreaterThan(-200);
      expect(distance).toBeLessThan(500);
    }
    expect(traffic.getSignalColours()).toEqual([]);
  });
});
