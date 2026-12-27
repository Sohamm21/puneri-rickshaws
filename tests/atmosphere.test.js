import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { enableAerialPerspective } from '../client/world/aerialPerspective.js';
import {
  blendHorizon,
  createSkyGrid,
  getHorizonColours,
  getSkyColour,
  getSunColour
} from '../client/world/atmosphere.js';

const HIGH_SUN = { x: 0.6, y: 0.8, z: 0 };
const LOW_SUN = { x: Math.sqrt(1 - 0.15 ** 2), y: 0.15, z: 0 };
const UP = { x: 0, y: 1, z: 0 };

// Which way { across, down } on the sky picture looks.
function lookAt(across, down) {
  const turn = (across - 0.5) * Math.PI * 2;
  const elevation = (Math.PI / 2) * (1 - down);
  const flat = Math.cos(elevation);
  return { x: Math.cos(turn) * flat, y: Math.sin(elevation), z: Math.sin(turn) * flat };
}

describe('light scattered by the air', () => {
  it('makes the sky blue overhead and pale at the horizon', () => {
    const [red, , blue] = getSkyColour(UP, HIGH_SUN);
    const [sideRed, , sideBlue] = getHorizonColours(HIGH_SUN).side;
    expect(blue - red).toBeGreaterThan(0.15);
    expect(Math.abs(sideBlue - sideRed)).toBeLessThan(0.1);
    expect(sideRed).toBeGreaterThan(red + 0.15);
  });

  it('glows around the sun', () => {
    const { away, towards } = getHorizonColours(HIGH_SUN);
    expect(towards[0]).toBeGreaterThan(away[0]);
  });

  it('takes more blue out of the sunlight when the sun is low', () => {
    const [, , highBlue] = getSunColour(HIGH_SUN);
    const [, , lowBlue] = getSunColour(LOW_SUN);
    expect(highBlue).toBeLessThan(1);
    expect(lowBlue).toBeLessThan(highBlue / 2);
  });

  it('is close to exact on the coarse grid that the sky is painted with', () => {
    const getColour = createSkyGrid(HIGH_SUN);
    for (const [across, down] of [
      [0.13, 0.3],
      [0.5, 0.62],
      [0.77, 0.93],
      [0.999, 0.99]
    ]) {
      const exact = getSkyColour(lookAt(across, down), HIGH_SUN);
      getColour({ across, down }).forEach((value, i) =>
        expect(Math.abs(value - exact[i])).toBeLessThan(0.015)
      );
    }
  });
});

describe('aerial perspective', () => {
  it('ends in the colour of the sky, whichever way one looks', () => {
    const horizon = getHorizonColours(HIGH_SUN);
    for (let turn = 0; turn < Math.PI; turn += 0.3) {
      const sky = getSkyColour({ x: Math.cos(turn), y: 0, z: Math.sin(turn) }, HIGH_SUN);
      blendHorizon(horizon, Math.cos(turn)).forEach((value, i) =>
        expect(Math.abs(value - sky[i])).toBeLessThan(0.03)
      );
    }
  });

  it('replaces the fog of three.js, however often it is switched on', () => {
    enableAerialPerspective(HIGH_SUN);
    enableAerialPerspective(HIGH_SUN);
    expect(ShaderChunk.fog_pars_fragment).toContain('varying vec3 vHazeView;');
    expect(ShaderChunk.fog_fragment).not.toContain('vFogDepth');
  });
});
