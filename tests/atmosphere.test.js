import { ShaderChunk, ShaderLib, UniformsUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { enableAerialPerspective, setHaze } from '../client/world/aerialPerspective.js';
import {
  createSkyGrid,
  getHorizonColours,
  getSkyColour,
  getSunColour,
  pickHorizonColour
} from '../client/world/atmosphere.js';
import { DAYLIGHT } from '../client/world/daylight.js';
import { TIMES_OF_DAY } from '../shared/timeOfDay.js';

const HIGH_SUN = { x: 0.6, y: 0.8, z: 0 };
const LOW_SUN = { x: Math.sqrt(1 - 0.15 ** 2), y: 0.15, z: 0 };
const DAY = { sun: HIGH_SUN, exposure: 17 };
const EVENING = { sun: LOW_SUN, exposure: 11 };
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
    const [red, , blue] = getSkyColour(UP, DAY);
    const [sideRed, , sideBlue] = pickHorizonColour(getHorizonColours(DAY), 0);
    expect(blue - red).toBeGreaterThan(0.15);
    expect(Math.abs(sideBlue - sideRed)).toBeLessThan(0.1);
    expect(sideRed).toBeGreaterThan(red + 0.15);
  });

  it('glows around the sun', () => {
    const colours = getHorizonColours(DAY);
    expect(colours[0][0]).toBeGreaterThan(colours.at(-1)[0]);
  });

  it('takes more blue out of the sunlight when the sun is low', () => {
    const [, , highBlue] = getSunColour(HIGH_SUN);
    const [, , lowBlue] = getSunColour(LOW_SUN);
    expect(highBlue).toBeLessThan(1);
    expect(lowBlue).toBeLessThan(highBlue / 2);
  });

  it('is close to exact on the coarse grid that the sky is painted with', () => {
    const getColour = createSkyGrid(DAY);
    for (const [across, down] of [
      [0.13, 0.3],
      [0.5, 0.62],
      [0.77, 0.93],
      [0.999, 0.99]
    ]) {
      const exact = getSkyColour(lookAt(across, down), DAY);
      getColour({ across, down }).forEach((value, i) =>
        expect(Math.abs(value - exact[i])).toBeLessThan(0.015)
      );
    }
  });
});

describe('the times of day', () => {
  const looking = ({ sun }) => ({ x: -sun.x, y: 0.5, z: -sun.z });

  it('have the same names as in the rules', () => {
    expect(Object.keys(DAYLIGHT)).toEqual(TIMES_OF_DAY);
  });

  it('are warm near a low sun and blue all over after sunset', () => {
    const [red, , blue] = getHorizonColours(DAYLIGHT.golden.sky)[4];
    expect(red).toBeGreaterThan(blue + 0.05);
    for (const direction of [UP, looking(DAYLIGHT.blue.sky)]) {
      const [duskRed, duskGreen, duskBlue] = getSkyColour(direction, DAYLIGHT.blue.sky);
      expect(duskBlue).toBeGreaterThan(duskGreen);
      expect(duskGreen).toBeGreaterThan(duskRed);
      expect(duskBlue).toBeLessThan(0.7);
    }
  });

  it('light the lamps further the later it is', () => {
    const lit = TIMES_OF_DAY.map((name) => DAYLIGHT[name].nightfall);
    expect(lit[0]).toBe(0);
    expect(lit).toEqual([...lit].sort());
  });
});

describe('aerial perspective', () => {
  it.each([
    ['noon', DAY],
    ['evening', EVENING]
  ])('ends in the colour of the sky at %s, whichever way one looks', (name, air) => {
    const horizon = getHorizonColours(air);
    for (let turn = 0; turn < Math.PI; turn += 0.3) {
      const sky = getSkyColour({ x: Math.cos(turn), y: 0, z: Math.sin(turn) }, air);
      pickHorizonColour(horizon, Math.cos(turn)).forEach((value, i) =>
        expect(Math.abs(value - sky[i])).toBeLessThan(0.03)
      );
    }
  });

  it('replaces the fog of three.js, however often it is switched on', () => {
    enableAerialPerspective();
    enableAerialPerspective();
    expect(ShaderChunk.fog_pars_fragment).toContain('varying vec3 vHazeView;');
    expect(ShaderChunk.fog_fragment).not.toContain('vFogDepth');
  });

  it('can change its colours in materials that are in use already', () => {
    enableAerialPerspective();
    const { hazeColours } = UniformsUtils.clone(ShaderLib.standard.uniforms);
    setHaze(DAY);
    const before = [...hazeColours.value];
    setHaze(EVENING);
    expect([...hazeColours.value]).not.toEqual(before);
    expect(hazeColours.value[0]).toBeCloseTo(getHorizonColours(EVENING)[0][0]);
  });
});
