import { Group, Mesh, MeshStandardMaterial, ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { applyScans, chooseScan } from '../client/world/scans.js';
import { applySplats, chooseSplat } from '../client/world/splatting.js';
import { getMixSpot, paintGroundMix } from '../client/world/street/groundMix.js';
import { weatherGroup } from '../client/world/weathering.js';
import { STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';

const PHONE_TEXTURE_LIMIT = 4096;
const [DUST, FRESH_TAR, , CONCRETE] = [0, 1, 2, 3];

describe('what lies on the ground', () => {
  const map = loadFcRoad();
  const { data, width, height } = paintGroundMix(map);

  function valueAt(channel, distance, offset) {
    const [across, along] = getMixSpot(map.road, distance, offset);
    const column = Math.floor(across * width);
    return data[(Math.floor(along * height) * width + column) * 4 + channel] / 255;
  }

  // The average over the whole road at one offset.
  function average(channel, offset) {
    let sum = 0;
    let count = 0;
    for (let d = STREET.startDistance; d < STREET.endDistance; d++, count++) {
      sum += valueAt(channel, d, offset);
    }
    return sum / count;
  }

  it('fits in a texture that phones can load', () => {
    expect(height).toBeLessThanOrEqual(PHONE_TEXTURE_LIMIT);
    expect(data).toHaveLength(width * height * 4);
  });

  it('gathers dust along the edges, and wheels keep their tracks clean', () => {
    expect(average(DUST, 4.4)).toBeGreaterThan(average(DUST, 1.35) + 0.25);
    expect(average(DUST, 1.35)).toBeLessThan(0.25);
  });

  it('has concrete in some parking places and never on the road', () => {
    expect(average(CONCRETE, 5.5)).toBeGreaterThan(0.1);
    expect(average(CONCRETE, 5.5)).toBeLessThan(0.7);
    expect(average(CONCRETE, 3)).toBe(0);
  });

  it('has repairs, but not over zebra crossings', () => {
    expect(average(FRESH_TAR, 0)).toBeGreaterThan(0.02);
    expect(average(FRESH_TAR, 0)).toBeLessThan(0.4);
    for (const crossing of map.crossings) {
      for (let offset = -4; offset <= 4; offset += 0.5) {
        expect(valueAt(FRESH_TAR, crossing, offset)).toBe(0);
      }
    }
  });
});

describe('splat mapping', () => {
  it('mixes only the chosen layers, on top of the scan below', () => {
    const picture = { colour: 'colour', normal: 'normal', roughness: 'roughness' };
    const scans = { asphalt: picture, plaster: picture };
    const tar = chooseSplat(chooseScan(new MeshStandardMaterial(), 'asphalt'), {
      dust: 1
    });
    const group = weatherGroup(new Group().add(new Mesh(undefined, tar)));
    applyScans(group, scans);
    applySplats(group, 'mix', scans);

    const { vertexShader, fragmentShader } = ShaderLib.physical;
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    tar.onBeforeCompile(shader);
    expect(shader.uniforms.splatMap.value).toBe('mix');
    expect(shader.uniforms.concretePaint).toBeUndefined();
    const scanIsKnown = shader.fragmentShader.indexOf('vec3 scanTint =');
    expect(scanIsKnown).toBeGreaterThan(0);
    expect(shader.fragmentShader.indexOf('vec4 splat =')).toBeGreaterThan(scanIsKnown);
  });
});
