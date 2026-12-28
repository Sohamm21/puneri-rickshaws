import { PerspectiveCamera } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createGarbageHeaps } from '../client/world/street/garbageHeaps.js';
import { createLitter, getDrawnHeight } from '../client/world/street/litter.js';
import { GARBAGE, LITTER, STREET } from '../shared/config.js';
import { isCleanFront } from '../shared/street/cleanPlaces.js';
import { loadMap } from '../shared/maps/index.js';
import { CAMPUSES, SHOPS } from '../shared/maps/fcRoad/places.js';
import { placeGarbage } from '../shared/street/garbage.js';
import { isInOpening } from '../shared/street/kerbs.js';
import { isNearLane } from '../shared/street/lanes.js';
import { placeLitter, placeStains } from '../shared/street/litter.js';
import { getPotholeDepth } from '../shared/street/potholes.js';

const MOST_TRIANGLES_NEAR = 4000;

// Node has no canvas, so drawing calls on textures are ignored.
function createFakeCanvas() {
  const context = new Proxy({}, { get: () => () => ({}), set: () => true });
  return { getContext: () => context };
}

describe('litter', () => {
  const map = loadMap();
  const garbage = placeGarbage(map);
  const litter = placeLitter(map, garbage);
  const stains = placeStains(map);
  const everything = [...litter, ...stains, ...garbage.heaps, ...garbage.bins].map(
    (thing) => ({ ...thing, spot: map.road.nearest(thing.x, thing.z) })
  );
  const getSide = ({ offset }) => (offset > 0 ? 'east' : 'west');

  beforeAll(() => vi.stubGlobal('document', { createElement: createFakeCanvas }));
  afterAll(() => vi.unstubAllGlobals());

  it('is the same every time', () => {
    expect(placeGarbage(map)).toEqual(garbage);
    expect(placeLitter(map, garbage)).toEqual(litter);
    expect(placeStains(map)).toEqual(stains);
  });

  it('keeps every shop with a real name and every college gate clean', () => {
    const fronts = [
      ...SHOPS,
      ...CAMPUSES.map(({ side, gate }) => ({ side, distance: gate }))
    ];
    for (const { side, distance } of fronts) {
      expect(isCleanFront(map.places, side, distance)).toBe(true);
      const nearby = everything.filter(
        ({ spot }) =>
          getSide(spot) === side &&
          Math.abs(spot.offset) < LITTER.cleanDepth &&
          Math.abs(spot.distance - distance) < LITTER.cleanFront.shop
      );
      expect(nearby).toEqual([]);
    }
  });

  it('keeps the mouths of the lanes clear', () => {
    for (const { spot } of everything) {
      const outward = Math.abs(spot.offset);
      if (outward < STREET.roadHalfWidth - 1 || outward > STREET.boundaryOffset) continue;
      expect(isInOpening(map.kerbs.openings, getSide(spot), spot.distance)).toBe(false);
    }
  });

  it('gathers beside the road and the walls, not where wheels sweep', () => {
    const onRoad = litter.filter(
      ({ x, z }) => Math.abs(map.road.nearest(x, z).offset) < LITTER.roadEdge.offset[0]
    );
    expect(litter.length).toBeGreaterThan(1500);
    expect(onRoad.length).toBeLessThan(litter.length * 0.05);
    const inLanes = litter.filter(
      ({ x, z }) => Math.abs(map.road.nearest(x, z).offset) > STREET.boundaryOffset + 3
    );
    const inMiddle = inLanes.filter(({ x, z }) => isNearLane(map.lanes, x, z, -1.4));
    expect(inLanes.length).toBeGreaterThan(300);
    expect(inMiddle.length).toBeLessThan(inLanes.length * 0.05);
  });

  it('lies on the ground, and not over a pothole', () => {
    for (const { x, z } of litter) {
      expect(getPotholeDepth(map.potholes, x, z)).toBe(0);
      const above = getDrawnHeight(map, x, z) - map.surfaceHeightAt(x, z);
      expect(above).toBeGreaterThanOrEqual(0);
      expect(above).toBeLessThan(0.04);
    }
  });

  it('puts heaps and bins on the footpath, out of the way', () => {
    const onRoad = garbage.heaps.filter(({ side }) => side);
    expect(garbage.heaps.length).toBeGreaterThanOrEqual(6);
    expect(garbage.heaps.length).toBeLessThanOrEqual(10);
    expect(garbage.heaps.filter(({ hasSign }) => hasSign)).toHaveLength(2);
    expect(garbage.bins.length).toBeGreaterThan(5);
    for (const { x, z } of [...onRoad, ...garbage.bins]) {
      const outward = Math.abs(map.road.nearest(x, z).offset);
      expect(outward - GARBAGE.heapHalfWidth).toBeGreaterThan(STREET.roadHalfWidth + 1);
      expect(isNearLane(map.lanes, x, z, 0.8)).toBe(false);
    }
  });

  it('stands the wall with the pati off the footpath, right behind a heap', () => {
    const { wall, heaps } = garbage;
    for (const [x, z] of wall.outline) {
      const { offset } = map.road.nearest(x, z);
      expect(Math.abs(offset)).toBeGreaterThan(STREET.boundaryOffset);
      expect(isNearLane(map.lanes, x, z, 0.2)).toBe(false);
    }
    const gaps = heaps.map((heap) => Math.hypot(heap.x - wall.x, heap.z - wall.z));
    expect(Math.min(...gaps)).toBeLessThan(1.2);
  });

  it('draws only what is near, with few triangles', () => {
    const { group } = createLitter(map, garbage, []);
    const heaps = createGarbageHeaps(garbage.heaps, () => 0).children[0];
    const camera = new PerspectiveCamera();
    for (let distance = 20; distance < map.road.end; distance += 15) {
      const { x, z } = map.road.at(distance);
      camera.position.set(x, 3, z);
      camera.updateMatrixWorld();
      let triangles = 0;
      for (const nearby of [group, heaps]) {
        nearby.update(camera);
        for (const { visible, geometry } of nearby.children) {
          const corners = geometry.index?.count ?? geometry.attributes.position.count;
          if (visible) triangles += corners / 3;
        }
      }
      // Half of what is all around is behind the camera.
      expect(triangles / 2).toBeLessThan(MOST_TRIANGLES_NEAR);
    }
  });
});
