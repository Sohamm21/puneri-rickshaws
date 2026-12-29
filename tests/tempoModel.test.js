import { Box3, Vector3 } from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { MOST_PLATES } from '../client/world/street/carAtlas.js';
import { layOutNumber } from '../client/world/street/platePaint.js';
import { tightenRope } from '../client/world/traffic/tempoLoad.js';
import { TEMPO_LOOKS } from '../client/world/traffic/tempoLooks.js';
import { createTempoLevels } from '../client/world/traffic/tempoModel.js';
import { paintTempo } from '../client/world/traffic/tempoPicture.js';
import { BED, CAB, TEMPO } from '../client/world/traffic/tempoShape.js';
import { TRAFFIC } from '../shared/config.js';

// Most triangles for each level, from the nearest to the furthest.
const MOST_TRIANGLES = [10500, 3600, 900];
// Metres that mirrors and lamps may stick out of what others bump into.
const MIRROR = 0.16;

// Node has no canvas, so drawing the soft shadow is ignored.
const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop() {} }), set: () => true }
);
vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
afterAll(() => vi.unstubAllGlobals());

// The solid mesh of a model, without its soft shadow.
const getMesh = ({ model }) => model.children[0];

describe.each(TEMPO_LOOKS)('a tempo with $load', (look) => {
  const levels = createTempoLevels(look);

  it('gets lighter with distance', () => {
    levels.forEach((level, i) => {
      const { count } = getMesh(level).geometry.attributes.position;
      expect(count / 3).toBeLessThan(MOST_TRIANGLES[i]);
    });
  });

  it('is as big as what others bump into, at every distance', () => {
    const { halfWidth, halfLength, height } = TRAFFIC.kinds.tempo;
    for (const level of levels) {
      const { min, max } = new Box3().setFromObject(getMesh(level));
      expect(max.x).toBeLessThan(halfWidth + MIRROR);
      expect(max.x).toBeCloseTo(-min.x, 1);
      expect(max.z).toBeLessThan(halfLength + 0.03);
      expect(max.z).toBeGreaterThan(halfLength - 0.1);
      expect(-min.z).toBeLessThan(halfLength + 0.03);
      expect(-min.z).toBeGreaterThan(halfLength - 0.1);
      expect(max.y).toBeLessThan(height + 0.03);
      expect(min.y).toBeGreaterThan(-0.01);
    }
  });

  it('has sound points and slopes everywhere', () => {
    for (const level of levels) {
      const { position, normal, carUv } = getMesh(level).geometry.attributes;
      for (const { array } of [position, normal, carUv]) {
        expect(array.every(Number.isFinite)).toBe(true);
      }
      expect(carUv.array.every((value) => value >= 0 && value <= 1)).toBe(true);
    }
  });

  it('has a load that is seen from above', () => {
    const { position } = getMesh(levels[0]).geometry.attributes;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    let up = 0;
    for (let i = 0; i < position.count; i += 3) {
      [a, b, c].forEach((corner, j) => corner.fromBufferAttribute(position, i + j));
      const isLoad = [a, b, c].every(
        ({ y, z }) => y > BED.top + 0.1 && z > CAB.back + 0.1
      );
      if (isLoad) up += b.sub(a).cross(c.sub(a)).y;
    }
    // Twice the area that faces the sky, less what faces the road.
    expect(up).toBeGreaterThan(0.5);
  });

  it('has a number that fits its plate', () => {
    for (const [x] of layOutNumber(look.number).flat()) {
      expect(Math.abs(x)).toBeLessThan(0.23);
    }
  });
});

describe('the picture of the tempos', () => {
  const picture = paintTempo(0.5);

  // Colour and share of paint at a place in metres.
  function read(region, x, y) {
    const [u, v] = TEMPO.atlas.getUv(region, x, y);
    const column = Math.floor(u * picture.width);
    const at = (Math.floor(v * picture.height) * picture.width + column) * 4;
    return [...picture.colours.slice(at, at + 4)];
  }

  it('has a plate for every look', () => {
    expect(TEMPO_LOOKS.length).toBeLessThanOrEqual(MOST_PLATES - 1);
    expect(new Set(TEMPO_LOOKS.map(({ number }) => number)).size).toBe(
      TEMPO_LOOKS.length
    );
    TEMPO_LOOKS.forEach((look, i) => {
      const [red, , blue] = read(`plate${i}`, -0.235, 0.04);
      expect(red).toBeGreaterThan(200);
      expect(blue).toBeLessThan(60);
    });
  });

  it('has dark glass, and leaves the door to the paint', () => {
    expect(Math.max(...read('front', 0.1, 1.3).slice(0, 3))).toBeLessThan(90);
    expect(Math.max(...read('side', -0.9, 1.3).slice(0, 3))).toBeLessThan(90);
    expect(read('side', -0.9, 0.7)[3]).toBeGreaterThan(200);
  });

  it('has no area that lies on another one', () => {
    const areas = TEMPO.atlas.listAreas(1).map(([, area]) => area);
    areas.forEach((area, i) => {
      expect(area.left + area.columns).toBeLessThanOrEqual(TEMPO.atlas.width);
      expect(area.bottom + area.rows).toBeLessThanOrEqual(TEMPO.atlas.height);
      for (const other of areas.slice(i + 1)) {
        const isApart =
          area.left + area.columns <= other.left ||
          other.left + other.columns <= area.left ||
          area.bottom + area.rows <= other.bottom ||
          other.bottom + other.rows <= area.bottom;
        expect(isApart).toBe(true);
      }
    });
  });
});

describe('a rope over the load', () => {
  it('is tight: it touches only what stands out', () => {
    const way = tightenRope([
      [1, 0],
      [-1, 0],
      [-0.5, 1],
      [0, 0.6],
      [0.5, 1]
    ]);
    expect(way).toEqual([
      [-1, 0],
      [-0.5, 1],
      [0.5, 1],
      [1, 0]
    ]);
  });
});
