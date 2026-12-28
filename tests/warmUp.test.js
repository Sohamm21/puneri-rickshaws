import { Group, InstancedMesh, LOD, Mesh, Scene, SpotLight } from 'three';
import { describe, expect, it } from 'vitest';
import { prepareShaders, warmUp, warmUpSlowly } from '../client/world/warmUp.js';

// Draws nothing, but remembers how things looked at that moment.
function createFakeRenderer(look) {
  const seen = [];
  return { seen, render: () => seen.push(look()) };
}

describe('warming up the graphics card', () => {
  it('draws hidden things and empty crowds once, and then hides them again', () => {
    const hidden = new Mesh();
    hidden.visible = false;
    const crowd = new InstancedMesh(undefined, undefined, 5);
    crowd.count = 0;
    const levels = new LOD();
    const scene = new Scene().add(hidden, crowd, levels);
    const look = () => [
      hidden.visible,
      hidden.frustumCulled,
      crowd.count,
      levels.autoUpdate
    ];
    const renderer = createFakeRenderer(look);
    warmUp(renderer, scene, null);
    expect(renderer.seen).toEqual([[true, false, 1, false]]);
    expect(look()).toEqual([false, true, 0, true]);
  });

  it('leaves lights as they are', () => {
    const light = new SpotLight();
    const lamp = new Group().add(light);
    lamp.visible = false;
    const renderer = createFakeRenderer(() => lamp.visible);
    warmUp(renderer, new Scene().add(lamp), null);
    expect(renderer.seen).toEqual([false]);
  });

  it('draws a big street in parts, each thing once', async () => {
    const things = Array.from({ length: 60 }, () => new Mesh());
    const scene = new Scene().add(...things);
    const shown = () => things.filter(({ layers }) => layers.mask !== 0);
    const renderer = createFakeRenderer(shown);
    const progress = [];
    await warmUpSlowly(renderer, scene, null, (share) => progress.push(share));
    expect(renderer.seen.length).toBeGreaterThan(1);
    expect(renderer.seen.flat()).toEqual(things);
    expect(progress.at(-1)).toBe(1);
    expect(shown()).toHaveLength(60);
  });

  it('waits until every shader is ready', async () => {
    let looks = 0;
    const programs = [{ isReady: () => true }, { isReady: () => ++looks > 2 }];
    const renderer = { compile: () => {}, info: { programs } };
    const progress = [];
    await prepareShaders(renderer, new Scene(), null, {
      onProgress: (share) => progress.push(share)
    });
    expect(progress).toEqual([0.5, 0.5]);
  });
});
