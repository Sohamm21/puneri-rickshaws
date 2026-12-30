import { Matrix4, Object3D } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AUTO_LOOKS } from '../shared/looks.js';
import { createRivalModel } from '../client/world/rivals/rivalModel.js';

const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop() {} }), set: () => true }
);
const STANDING = {
  y: 0,
  yaw: 0,
  speed: 0,
  steer: 0,
  tilt: 0,
  crossfall: 0,
  travelled: 0
};
let model;

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  model = createRivalModel(5);
});
afterAll(() => vi.unstubAllGlobals());

const getMeshes = () => model.group.children.filter((mesh) => mesh.isInstancedMesh);
const countTriangles = (meshes) =>
  meshes.reduce(
    (sum, { geometry, count }) =>
      sum + (count * (geometry.index ?? geometry.attributes.position).count) / 3,
    0
  );

describe('rival rickshaws', () => {
  it('draws all of them in a handful of draw calls', () => {
    model.show([STANDING]);
    const meshes = getMeshes();
    expect(meshes.length).toBeLessThanOrEqual(8);
    expect(countTriangles(meshes)).toBeLessThan(24000);
    const casting = meshes.filter(({ castShadow }) => castShadow);
    expect(casting.length).toBeLessThan(meshes.length);
  });

  it('puts each one where it drives, and nobody where nobody is', () => {
    model.show([
      { ...STANDING, x: 5, z: 1 },
      { ...STANDING, x: -5, z: 2, travelled: 7 }
    ]);
    for (const mesh of getMeshes()) {
      const perRival = mesh.count / 2;
      const place = new Matrix4();
      mesh.getMatrixAt(0, place);
      expect(Math.abs(place.elements[12] - 5)).toBeLessThan(1);
      mesh.getMatrixAt(perRival, place);
      expect(Math.abs(place.elements[12] + 5)).toBeLessThan(1);
    }
    model.show([]);
    expect(getMeshes().every(({ count, visible }) => count === 0 && !visible)).toBe(true);
  });

  it('draws every look once it is prepared, and builds it only once', () => {
    for (const { id } of AUTO_LOOKS) {
      expect(model.prepare(id)).toBe(id !== 'classic');
      expect(model.prepare(id)).toBe(false);
      model.show([{ ...STANDING, look: id }]);
      const shown = getMeshes().filter(({ visible }) => visible);
      expect(countTriangles(shown)).toBeLessThan(31000);
      for (const { geometry } of shown)
        expect(geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    }
    model.show([]);
  });

  it('lights the tail lamps of those who brake, and of nobody else', () => {
    model.show([
      { ...STANDING, x: 5, isBraking: true },
      { ...STANDING, x: -5, isBraking: false }
    ]);
    const bodies = getMeshes().filter(
      ({ geometry, visible }) => visible && geometry.attributes.braking
    );
    expect(bodies.length).toBeGreaterThan(0);
    for (const { geometry, count } of bodies) {
      const lit = [...geometry.attributes.braking.array.slice(0, count)];
      expect(lit).toEqual(lit.map((_, i) => (i < count / 2 ? 1 : 0)));
    }
    model.show([]);
  });

  it('takes the number plates along', () => {
    const plates = [new Object3D(), new Object3D()];
    model.show(
      [
        { ...STANDING, x: 5, z: 1 },
        { ...STANDING, x: -5, z: 2 }
      ],
      plates
    );
    expect(plates.map(({ matrix }) => Math.sign(matrix.elements[12]))).toEqual([1, -1]);
  });
});
