import { Matrix4, Object3D } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
