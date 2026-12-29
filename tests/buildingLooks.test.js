import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { planBuildings } from '../client/world/street/buildings.js';
import { chooseWindows } from '../client/world/street/litWindows.js';
import { drawWindows, WINDOW_PICTURE } from '../client/world/street/windowPictures.js';
import { loadMap } from '../shared/maps/index.js';

describe('the looks of the buildings', () => {
  const plans = planBuildings(loadMap().buildings);

  it('differ in height, windows and balconies', () => {
    const countKinds = (read) => new Set(plans.map(read)).size;
    expect(countKinds(({ upperLevels }) => upperLevels)).toBeGreaterThan(4);
    expect(countKinds(({ look }) => look.bayWidth)).toBeGreaterThan(2);
    expect(countKinds(({ look }) => look.balconies)).toBe(4);
    expect(countKinds(({ look }) => look.hasTerrace)).toBe(2);
  });

  it('keep every window inside the picture', () => {
    const context = {
      fillRect(x, y, width, height) {
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(WINDOW_PICTURE.width);
        expect(y + height).toBeLessThanOrEqual(WINDOW_PICTURE.height);
      }
    };
    drawWindows(context, 'colour');
    drawWindows(context, 'relief');
  });

  // An update of three.js that words these parts differently would bring back repeating windows.
  it('replace every reading of the repeating picture', () => {
    const names = ['map_fragment', 'roughnessmap_fragment', 'bumpmap_pars_fragment'];
    const shader = {
      uniforms: {},
      vertexShader: '',
      fragmentShader: names.map((name) => `#include <${name}>`).join('\n')
    };
    const material = { userData: {} };
    chooseWindows(material, { kinds: 4, shapes: 4 });
    material.onBeforeCompile(shader);
    expect(ShaderChunk.map_fragment).toContain('texture2D');
    expect(shader.fragmentShader).not.toMatch(/texture2D|v(Bump|Roughness)MapUv/);
  });
});
