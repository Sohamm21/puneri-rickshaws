import { BoxGeometry, Group, Mesh, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { createDetailedInstances } from '../client/detailedInstances.js';

// A model made of `meshCount` meshes.
function createModel(meshCount = 1) {
  return new Group().add(
    ...Array.from({ length: meshCount }, () => new Mesh(new BoxGeometry()))
  );
}

// Looks north from the origin and returns how many copies each mesh draws.
function countDrawn(instances) {
  const camera = new PerspectiveCamera(48, 2, 0.3, 320);
  camera.updateMatrixWorld();
  instances.update(camera);
  return instances.children.map(({ visible, count }) => (visible ? count : 0));
}

describe('detailed instances', () => {
  const ahead = (metres) => ({ x: 0, z: -metres });

  it('picks a model for each copy by its own distance', () => {
    const levels = [
      { model: createModel(2), upTo: 20 },
      { model: createModel(), upTo: 50 },
      { model: createModel() }
    ];
    const places = [ahead(5), ahead(19), ahead(21), ahead(60), ahead(90), ahead(120)];
    expect(countDrawn(createDetailedInstances(levels, places))).toEqual([2, 2, 1, 3]);
  });

  it('does not switch to and fro when a copy hovers around the limit', () => {
    const levels = [{ model: createModel(), upTo: 20 }, { model: createModel() }];
    const instances = createDetailedInstances(levels, [ahead(21)], { isMoving: true });
    const getDrawn = (metres) => {
      instances.moveCopy(0, ahead(metres));
      return countDrawn(instances);
    };
    expect(getDrawn(21)).toEqual([0, 1]);
    expect(getDrawn(19)).toEqual([0, 1]);
    expect(getDrawn(15)).toEqual([1, 0]);
    expect(getDrawn(19)).toEqual([1, 0]);
  });

  it('leaves out copies behind the camera, unless their shadow could reach the view', () => {
    const levels = [{ model: createModel() }];
    const places = [ahead(10), ahead(-10)];
    expect(countDrawn(createDetailedInstances(levels, places))).toEqual([1]);
    expect(countDrawn(createDetailedInstances(levels, places, { reach: 18 }))).toEqual([
      2
    ]);
  });

  it('is updated by the renderer, which skips groups', () => {
    const instances = createDetailedInstances([{ model: createModel() }], [ahead(5)]);
    expect(instances.isLOD && instances.autoUpdate).toBe(true);
    expect(instances.isGroup).toBeFalsy();
  });

  it('gives every copy its own look, whichever are in view', () => {
    const looks = [
      { ...ahead(-60), ownLook: [1, 0, 0, 0.5] },
      { ...ahead(5), ownLook: [0, 1, 0, 0.25] },
      { ...ahead(30), ownLook: [0, 0, 1, 0] }
    ];
    const levels = [{ model: createModel(), upTo: 20 }, { model: createModel() }];
    const instances = createDetailedInstances(levels, looks, { hasOwnLooks: true });
    expect(countDrawn(instances)).toEqual([1, 1]);
    const shown = instances.children.map(({ geometry }) => [
      ...geometry.attributes.ownLook.array.slice(0, 4)
    ]);
    expect(shown).toEqual([looks[1].ownLook, looks[2].ownLook]);
  });
});
