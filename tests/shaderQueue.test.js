import { Group, InstancedMesh, Mesh, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { createShaderQueue } from '../client/world/shaderQueue.js';

// A graphics card that writes down what it is asked for. Every shader takes it `looks` looks, and `canTell` says
// whether the page can see when a single one is ready.
function createFakeRenderer({ canTell, looks = 0 }) {
  const steps = [];
  const programs = [];
  let left = 0;
  const gl = {
    UNSIGNALED: 0,
    fenceSync: () => {
      left = looks;
      return {};
    },
    flush() {},
    getSyncParameter: () => (left-- > 0 ? 0 : 1),
    deleteSync() {}
  };
  const renderer = {
    compile(root) {
      root.traverse(({ name }) => {
        let toGo = looks;
        steps.push(`begin ${name}`);
        programs.push({
          isReady: () => !canTell || toGo-- <= 0,
          getUniforms: () => steps.push(`finish ${name}`)
        });
      });
    },
    getContext: () => gl,
    info: { programs },
    extensions: { has: () => canTell }
  };
  return { renderer, steps };
}

// Things with a material of their own, by these names.
const createThings = (names) => names.map((name) => Object.assign(new Mesh(), { name }));

describe('preparing shaders', () => {
  it('begins while the page goes on, and only once for things that look alike', async () => {
    const { renderer, steps } = createFakeRenderer({ canTell: true });
    const [first, same, second] = createThings(['first', 'same', 'second']);
    same.material = first.material;
    const copies = new InstancedMesh(undefined, first.material, 2);
    copies.name = 'copies';
    const scene = new Scene().add(first, same, copies);
    const queue = createShaderQueue(renderer, scene, null);
    queue.add(scene);
    expect(steps).toEqual(['begin first']);
    // The rest of the street comes later, together with what is known already.
    scene.add(new Group().add(second));
    queue.add(scene);
    await queue.finish();
    expect(steps).toEqual(['begin first', 'begin copies', 'begin second']);
  });

  it('waits until every shader is ready', async () => {
    const { renderer } = createFakeRenderer({ canTell: true, looks: 1 });
    const queue = createShaderQueue(renderer, new Scene(), null);
    queue.add(new Group().add(...createThings(['first', 'second'])));
    const progress = [];
    await queue.finish((share) => progress.push(share));
    expect(progress).toEqual([0]);
    expect(renderer.info.programs.every((program) => program.isReady())).toBe(true);
  });

  it('begins a few at a time and asks last, where asking stops the page', async () => {
    const { renderer, steps } = createFakeRenderer({ canTell: false, looks: 2 });
    const queue = createShaderQueue(renderer, new Scene(), null);
    queue.add(new Group().add(...createThings(['a', 'b', 'c', 'd'])));
    expect(steps).toEqual(['begin a', 'begin b', 'begin c']);
    const progress = [];
    await queue.finish((share) => progress.push(share));
    expect(steps).toEqual([
      'begin a',
      'begin b',
      'begin c',
      'begin d',
      'finish a',
      'finish b',
      'finish c',
      'finish d'
    ]);
    expect(progress).toEqual([0.25, 0.5, 0.75, 1]);
  });

  it('does not wait for ever once the picture is lost', async () => {
    const { renderer } = createFakeRenderer({ canTell: false });
    renderer.getContext().fenceSync = () => null;
    const queue = createShaderQueue(renderer, new Scene(), null);
    queue.add(new Group().add(...createThings(['only'])));
    await expect(queue.finish()).resolves.toBeUndefined();
  });
});
