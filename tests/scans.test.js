import { existsSync } from 'node:fs';
import { Group, Mesh, MeshStandardMaterial, ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { applyScans, chooseScan, SCANS } from '../client/world/scans.js';
import { weatherGroup } from '../client/world/weathering.js';

const PICTURES = { colour: 'colour', normal: 'normal', roughness: 'roughness' };

function compile(material) {
  const { vertexShader, fragmentShader } = ShaderLib.physical;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}

describe('scans', () => {
  it('have all their pictures', () => {
    for (const name of Object.keys(SCANS)) {
      for (const kind of Object.keys(PICTURES)) {
        expect(existsSync(`public/textures/${name}-${kind}.jpg`), `${name} ${kind}`).toBe(
          true
        );
      }
    }
  });

  it('only go on materials that chose one, after the weather they rely on', () => {
    const wall = chooseScan(new MeshStandardMaterial(), 'plaster');
    const steel = new MeshStandardMaterial();
    const group = new Group().add(new Mesh(undefined, wall), new Mesh(undefined, steel));
    applyScans(weatherGroup(group), { plaster: PICTURES });

    const { uniforms, fragmentShader } = compile(wall);
    expect(uniforms.scanColour.value).toBe('colour');
    expect(uniforms.scanSize.value.x).toBe(SCANS.plaster.size[0]);
    const spotIsSet = fragmentShader.indexOf('vec2 weatherSpot =');
    expect(spotIsSet).toBeGreaterThan(0);
    expect(fragmentShader.indexOf('vec2 scanSpot =')).toBeGreaterThan(spotIsSet);
    expect(fragmentShader).toContain('scanSlope');
    expect(compile(steel).uniforms.scanColour).toBeUndefined();
  });
});
