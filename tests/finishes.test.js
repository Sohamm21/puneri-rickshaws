import { BoxGeometry, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { mergeColoured } from '../client/geometry.js';
import { changeShader } from '../client/shaderChanges.js';

const box = () => new BoxGeometry();

describe('finishes', () => {
  it('give each part of one mesh its own shine', () => {
    const [mesh, ...others] = mergeColoured(
      { chrome: 0xffffff, tyre: 0x111111, crate: 0x226688 },
      [{ chrome: [box()], tyre: [box()], crate: [box()] }],
      0.8
    ).children;
    expect(others).toHaveLength(0);
    const { finish } = mesh.geometry.attributes;
    const size = finish.count / 3;
    const read = (part) => [finish.getX(part * size), finish.getY(part * size)];
    const [chrome, tyre, crate] = [0, 1, 2].map(read);
    expect(chrome[0]).toBeLessThan(0.3);
    expect(chrome[1]).toBe(1);
    expect(tyre[0]).toBeGreaterThan(0.8);
    expect(tyre[1]).toBe(0);
    expect(crate[0]).toBeCloseTo(0.8);
  });

  it('cost nothing on models without any', () => {
    const [mesh] = mergeColoured({ wood: 0x6a5138 }, [{ wood: [box()] }]).children;
    expect(mesh.geometry.attributes.finish).toBeUndefined();
  });
});

describe('shader changes', () => {
  // Adds a word after an #include, as the real changes do.
  const add = (word) => (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#here', `#here ${word}`);
  };

  it('all stay, in the order they were added', () => {
    const material = new MeshStandardMaterial();
    changeShader(material, 'first', add('one'));
    changeShader(material, 'second', add('two'));
    const shader = { vertexShader: '#here' };
    material.onBeforeCompile(shader);
    expect(shader.vertexShader).toBe('#here one two');
    expect(material.customProgramCacheKey()).toBe('first second');
  });

  it('replace an earlier one with the same name', () => {
    const material = new MeshStandardMaterial();
    changeShader(material, 'first', add('one'));
    changeShader(material, 'first', add('two'));
    const shader = { vertexShader: '#here' };
    material.onBeforeCompile(shader);
    expect(shader.vertexShader).toBe('#here two');
  });
});
