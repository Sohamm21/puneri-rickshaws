import { Raycaster, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { placeBreakerSigns } from '../client/world/street/breakerSigns.js';
import { createBreakerView } from '../client/world/street/speedBreakers.js';
import { getMixSpot, paintGroundMix } from '../client/world/street/groundMix.js';
import { HEIGHTS } from '../client/world/street/surfaces.js';
import { SPEED_BREAKERS, STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { getTarHeight } from '../shared/street/roadSurface.js';
import {
  getBreakerHeight,
  getBreakerPoint,
  isOnBreaker
} from '../shared/street/speedBreakers.js';

const map = loadMap();
const { road, lanes, layout, crossings, potholes, speedBreakers } = map;
const onRoad = speedBreakers.filter(({ lane }) => lane === null);
const inLanes = speedBreakers.filter(({ lane }) => lane !== null);

function heightOn(breaker, along, across) {
  const { x, z } = getBreakerPoint(breaker, along, across);
  return getBreakerHeight(speedBreakers, x, z);
}

describe('places of speed breakers', () => {
  it('are few on the main road, of every kind, and one or two are unmarked', () => {
    expect(onRoad.length).toBeGreaterThanOrEqual(4);
    expect(onRoad.length).toBeLessThanOrEqual(6);
    expect(inLanes.length).toBeGreaterThan(1);
    const kinds = new Set(onRoad.map(({ kind }) => kind));
    expect(kinds).toEqual(new Set(Object.keys(SPEED_BREAKERS.kinds)));
    const unmarked = speedBreakers.filter(({ paint }) => paint === null);
    expect(unmarked.length).toBeGreaterThan(0);
    expect(unmarked.length).toBeLessThan(3);
  });

  it('keep clear of the ends, the start, crossings, junctions and potholes', () => {
    for (const { distance, halfLength } of onRoad) {
      const gapTo = (from, to = from) =>
        Math.max(from - distance, distance - to) - halfLength;
      expect(gapTo(road.start)).toBeGreaterThan(20);
      expect(gapTo(road.end)).toBeGreaterThan(20);
      expect(gapTo(road.spawn)).toBeGreaterThan(20);
      for (const crossing of crossings) {
        expect(gapTo(crossing - 1.6, crossing + 1.6)).toBeGreaterThan(2);
      }
      for (const { from, to } of [...layout.openings.east, ...layout.openings.west]) {
        expect(gapTo(from, to)).toBeGreaterThan(1);
      }
      for (const hole of potholes) {
        const { halfLength: reach } = hole;
        expect(gapTo(hole.distance - reach, hole.distance + reach)).toBeGreaterThan(1);
      }
    }
  });

  it('lie inside their lane, off the main road and away from other lanes', () => {
    for (const breaker of inLanes) {
      const others = lanes.filter(({ name }) => name !== breaker.lane);
      for (const across of [-breaker.halfWidth, 0, breaker.halfWidth]) {
        for (const along of [-breaker.halfLength, breaker.halfLength]) {
          const { x, z } = getBreakerPoint(breaker, along, across);
          expect(Math.abs(road.nearest(x, z).offset)).toBeGreaterThan(
            STREET.boundaryOffset
          );
          for (const { path, halfWidth } of others) {
            expect(Math.abs(path.nearest(x, z).offset)).toBeGreaterThan(halfWidth);
          }
        }
      }
    }
  });

  it('have nothing parked on them', () => {
    for (const { x, z } of [...layout.parkedCars, ...layout.parkedScooters]) {
      expect(isOnBreaker(speedBreakers, x, z, 0.9)).toBe(false);
    }
  });
});

describe('the height of speed breakers', () => {
  it('is right in the middle and nothing at the edges', () => {
    for (const breaker of speedBreakers) {
      const { halfLength, halfWidth, height } = breaker;
      expect(heightOn(breaker, 0, 0)).toBeCloseTo(height, 6);
      expect(heightOn(breaker, halfLength - 0.001, 0)).toBeLessThan(0.0001);
      expect(heightOn(breaker, halfLength + 0.01, 0)).toBe(0);
      expect(heightOn(breaker, 0, halfWidth - 0.001)).toBeLessThan(0.0001);
      expect(heightOn(breaker, 0, -halfWidth - 0.01)).toBe(0);
    }
    const spawn = road.at(road.spawn);
    expect(getBreakerHeight(speedBreakers, spawn.x, spawn.z)).toBe(0);
  });

  it('never jumps, along or across', () => {
    const step = 0.01;
    for (const breaker of speedBreakers) {
      const { halfLength, halfWidth, height } = breaker;
      for (let along = -halfLength - 0.1; along < halfLength + 0.1; along += step) {
        const here = heightOn(breaker, along, 1);
        expect(here).toBeLessThanOrEqual(height);
        expect(Math.abs(heightOn(breaker, along + step, 1) - here)).toBeLessThan(0.003);
      }
      for (let across = -halfWidth - 0.1; across < halfWidth + 0.1; across += step) {
        const change = heightOn(breaker, 0, across + step) - heightOn(breaker, 0, across);
        expect(Math.abs(change)).toBeLessThan(0.003);
      }
    }
  });
});

describe('the look of speed breakers', () => {
  // Node has no canvas, so drawing calls are ignored.
  beforeAll(() => {
    const gradient = { addColorStop() {} };
    const context = new Proxy({}, { get: () => () => gradient, set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('is as high as they feel, for few triangles', () => {
    const view = createBreakerView(speedBreakers);
    view.updateMatrixWorld(true);
    const triangles = view.children.reduce(
      (sum, { geometry }) => sum + geometry.index.count / 3,
      0
    );
    expect(triangles).toBeLessThan(2400);

    const down = new Vector3(0, -1, 0);
    for (const breaker of speedBreakers) {
      for (let along = -0.95; along < 1; along += 0.19) {
        for (let across = -0.95; across < 1; across += 0.19) {
          const { x, z } = getBreakerPoint(
            breaker,
            along * breaker.halfLength,
            across * breaker.halfWidth
          );
          const [hit] = new Raycaster(new Vector3(x, 5, z), down).intersectObject(view);
          // Between two rumble strips there is only road.
          if (!hit) continue;
          const ground = breaker.lane
            ? HEIGHTS.sideStreet
            : Math.max(
                HEIGHTS.road + getTarHeight(across * breaker.halfWidth),
                HEIGHTS.parking
              );
          const height = getBreakerHeight(speedBreakers, x, z);
          expect(Math.abs(hit.point.y - ground - height)).toBeLessThan(0.008);
        }
      }
    }
  });

  it('has no repair of the road running through it', () => {
    const { data, width, height } = paintGroundMix(map);
    for (const { distance } of onRoad) {
      for (let offset = -4; offset <= 4; offset += 0.5) {
        const [across, along] = getMixSpot(road, distance, offset);
        const pixel = Math.floor(along * height) * width + Math.floor(across * width);
        // The second channel is fresh tar.
        expect(data[pixel * 4 + 1]).toBe(0);
      }
    }
  });

  it('has a warning sign that no tree or stall hides', () => {
    const [sign] = placeBreakerSigns(map);
    for (const { x, z } of [...layout.trees, ...layout.stalls, ...layout.lamps]) {
      expect(Math.hypot(x - sign.x, z - sign.z)).toBeGreaterThan(1.6);
    }
  });
});
