import { Group, InstancedMesh, LOD, Mesh, Scene, SpotLight } from 'three';
import { describe, expect, it } from 'vitest';
import { warmUp } from '../client/world/warmUp.js';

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
});
