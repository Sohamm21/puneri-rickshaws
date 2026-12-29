import { Box3, Vector3 } from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { DRIVING_CAR_LOOKS, PARKED_CAR_LOOKS } from '../client/world/street/carLooks.js';
import { createCarLevels } from '../client/world/street/carModel.js';
import { CAR_SHAPES } from '../client/world/street/carShapes.js';
import { createLamps } from '../client/world/street/carLamps.js';
import { getCarBody } from '../client/world/street/carPicture.js';
import { createCarSurface } from '../client/world/street/carSurface.js';
import { CAR_FOOTPRINT } from '../shared/street/carParking.js';

// Most triangles for each level, from the nearest to the furthest.
const MOST_TRIANGLES = [7000, 2000, 350];
const NAMES = Object.keys(CAR_SHAPES);

// Node has no canvas, so drawing the soft shadow is ignored.
const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop() {} }), set: () => true }
);
vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
afterAll(() => vi.unstubAllGlobals());

// The solid mesh of a model, without its soft shadow.
const getMesh = ({ model }) => model.children[0];

describe.each(NAMES)('a %s', (shape) => {
  const levels = createCarLevels({ shape, colour: 0xffffff, steering: 0 });
  const surface = createCarSurface(CAR_SHAPES[shape]);

  it('gets lighter with distance', () => {
    levels.forEach((level, i) => {
      const { count } = getMesh(level).geometry.attributes.position;
      expect(count / 3).toBeLessThan(MOST_TRIANGLES[i]);
    });
  });

  it('is as big as the ground it covers, and equally big at every distance', () => {
    const boxes = levels.map((level) => new Box3().setFromObject(getMesh(level)));
    const { halfWidth, halfLength } = CAR_FOOTPRINT;
    for (const { min, max } of boxes) {
      expect(max.z).toBeLessThan(halfLength + 0.06);
      expect(-min.z).toBeLessThan(halfLength + 0.06);
      expect(max.z).toBeCloseTo(boxes[0].max.z, 0);
      expect(min.y).toBeGreaterThan(-0.01);
    }
    for (const [, , , width] of CAR_SHAPES[shape].outlines) {
      expect(width).toBeLessThanOrEqual(halfWidth);
    }
  });

  it('has sound points and slopes everywhere', () => {
    for (const level of levels) {
      const { position, normal } = getMesh(level).geometry.attributes;
      expect(position.array.every(Number.isFinite)).toBe(true);
      expect(normal.array.every(Number.isFinite)).toBe(true);
    }
  });

  it('has a surface that faces outwards and is the same on both sides', () => {
    for (const column of [0.2, 0.7, 1.5, 2.4, 2.8]) {
      const [x, , z] = surface.getPoint(column, 0.6);
      const [across, , along] = surface.getNormalInRow(column, surface.findRow(0.6));
      expect(x * across + z * along).toBeGreaterThan(0);
      const [mirrored, , sameZ] = surface.getPoint(-column, 0.6);
      expect([-mirrored, sameZ]).toEqual([x, z]);
    }
  });

  it('has lamps whose glass is seen from outside, on both sides', () => {
    for (const glass of Object.values(createLamps(getCarBody(shape), 'far')).flat()) {
      const { position } = glass.toNonIndexed().attributes;
      for (let i = 0; i < position.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((corner) =>
          new Vector3().fromBufferAttribute(position, i + corner)
        );
        const outwards = b.clone().sub(a).cross(c.clone().sub(a));
        if (outwards.length() < 1e-6) continue;
        expect(outwards.x * a.x + outwards.z * a.z).toBeGreaterThan(0);
      }
    }
  });

  it('measures round its corners', () => {
    const findColumn = surface.createCornerRuler(0.6, false);
    let last = surface.getPoint(0, 0.6);
    for (let metres = 0.02; metres < 1.2; metres += 0.02) {
      const point = surface.getPoint(findColumn(metres), 0.6);
      const step = Math.hypot(point[0] - last[0], point[2] - last[2]);
      expect(step).toBeCloseTo(0.02, 2);
      last = point;
    }
  });

  it('finds the column of a point again', () => {
    for (const column of [0.8, 1.2, 1.5, 1.9, 2.3]) {
      const [, , z] = surface.getPoint(column, 0.6);
      expect(surface.findColumn(z, 0.6)).toBeCloseTo(column, 3);
    }
  });
});

describe('the cars on the street', () => {
  it('have a known body type, and show every one of them', () => {
    const shapes = PARKED_CAR_LOOKS.map(({ shape }) => shape);
    expect(new Set(shapes)).toEqual(new Set(NAMES));
    for (const { shape } of DRIVING_CAR_LOOKS) expect(NAMES).toContain(shape);
  });
});
