import { Box3, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createBody } from '../client/rickshaw/body.js';
import { HEADLIGHT } from '../client/rickshaw/front.js';
import {
  getFrontPoint,
  getFrontPointAt,
  getTurn
} from '../client/rickshaw/frontShape.js';
import { createRickshawMaterials } from '../client/rickshaw/materials.js';
import { EXHAUST, RICKSHAW } from '../shared/config.js';

const materials = createRickshawMaterials();
let body;

const getBounds = (material) =>
  new Box3().setFromObject(body.children.find((mesh) => mesh.material === material));

// Whether a straight line between two points in the rickshaw meets a material.
function isBlocked(from, to, material) {
  const start = new Vector3(...from);
  const way = new Vector3(...to).sub(start);
  const ray = new Raycaster(start, way.clone().normalize(), 0, way.length());
  return (
    ray.intersectObject(body.children.find((mesh) => mesh.material === material)).length >
    0
  );
}

beforeAll(() => {
  body = createBody(materials);
  body.updateMatrixWorld(true);
});

describe('rickshaw body', () => {
  it('stays as large as the shape that collides', () => {
    for (const name of ['paint', 'hood', 'yellow']) {
      const { min, max } = getBounds(materials[name]);
      expect(max.x).toBeLessThan(RICKSHAW.halfWidth + 0.04);
      expect(max.z).toBeLessThan(RICKSHAW.halfLength + 0.04);
      expect(min.z).toBeGreaterThan(-RICKSHAW.halfLength);
    }
  });

  it('uses one mesh for each material', () => {
    expect(body.children).toHaveLength(Object.keys(materials).length);
  });

  it('has a hollow that the front wheel can steer and spring in', () => {
    const axle = -RICKSHAW.wheelbase / 2;
    const top = RICKSHAW.wheelRadius * 2 + RICKSHAW.suspension.travel;
    for (const x of [-0.15, 0, 0.15]) {
      const [, , z] = getFrontPointAt(x, top - 0.1);
      expect(z).toBeGreaterThan(axle + RICKSHAW.wheelRadius);
    }
  });

  it('can be seen through from the back window to the windscreen', () => {
    const [from, to] = [
      [0.2, 1.25, 2],
      [0.2, 1.25, -2]
    ];
    expect(isBlocked(from, to, materials.glass)).toBe(true);
    for (const name of ['hood', 'yellow', 'paint']) {
      expect(isBlocked(from, to, materials[name])).toBe(false);
    }
  });

  it('has its headlights and exhaust where their glow and smoke are', () => {
    const lamps = getBounds(materials.headlight);
    expect(lamps.max.x).toBeCloseTo(HEADLIGHT.x + HEADLIGHT.radius, 2);
    expect(lamps.min.z).toBeCloseTo(HEADLIGHT.z, 1);
    expect(getBounds(materials.trim).max.z).toBeCloseTo(EXHAUST.pipe.back, 1);
  });

  it('finds the same place on the front by metres as by turn', () => {
    const [x, , z] = getFrontPoint(getTurn(0.4, 1.2), 1.2);
    expect(x).toBeCloseTo(0.4);
    expect(z).toBeLessThan(-0.9);
  });
});
