import { readFileSync } from 'node:fs';
import { DataUtils, MathUtils, ShaderChunk, ShaderLib } from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { describe, expect, it } from 'vitest';
import { DAYLIGHT } from '../client/world/daylight.js';
import { measureHarmonics, readHarmonics } from '../client/world/harmonics.js';
import { getRoughness } from '../client/world/reflectionCube.js';
import { enableSimpleReflections } from '../client/world/simpleReflections.js';
import { balanceLight, createPlainPicture } from '../client/world/surroundingsPicture.js';

import { TIMES_OF_DAY } from '../shared/timeOfDay.js';

const { fromHalfFloat, toHalfFloat } = DataUtils;

// The photo of a time of day, as bright as the street uses it.
function readPhoto(name) {
  const { buffer, byteOffset, byteLength } = readFileSync(
    `public/surroundings/${name}.hdr`
  );
  const photo = new RGBELoader().parse(buffer.slice(byteOffset, byteOffset + byteLength));
  balanceLight(photo, DAYLIGHT[name].surroundings);
  return photo;
}

// The exact light on a surface that faces `way`, from every pixel of a picture.
function addUpLight({ data, width, height }, way) {
  const light = [0, 0, 0];
  for (let row = 0; row < height; row++) {
    const down = ((row + 0.5) / height) * Math.PI;
    for (let column = 0; column < width; column++) {
      const angle = ((column + 0.5) / width - 0.5) * 2 * Math.PI;
      const facing =
        Math.sin(down) * (Math.cos(angle) * way.x + Math.sin(angle) * way.z) +
        Math.cos(down) * way.y;
      if (facing <= 0) continue;
      const share = (facing * Math.sin(down) * 2 * Math.PI) / (width * height);
      for (let c = 0; c < 3; c++)
        light[c] += fromHalfFloat(data[(row * width + column) * 4 + c]) * share;
    }
  }
  return light;
}

const WAYS = [
  [0, 1, 0],
  [0, -1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0.6, 0.48, 0.64]
].map(([x, y, z]) => ({ x, y, z }));

describe('the nine colours of the surroundings', () => {
  it.each(TIMES_OF_DAY)('light things like the whole photo at %s', (name) => {
    const photo = readPhoto(name);
    const harmonics = measureHarmonics(photo, 0);
    for (const way of WAYS) {
      const exact = addUpLight(photo, way);
      const light = readHarmonics(harmonics, way);
      light.forEach((value, c) =>
        expect(Math.abs(value / exact[c] - 1), JSON.stringify(way)).toBeLessThan(0.07)
      );
    }
  });

  it('are the same on every side in even light', () => {
    const harmonics = measureHarmonics(createPlainPicture().image, 0);
    for (const way of WAYS)
      for (const value of readHarmonics(harmonics, way)) expect(value).toBeCloseTo(1, 2);
  });

  it('turn with the picture', () => {
    const [width, height] = [64, 32];
    const data = new Uint16Array(width * height * 4);
    // A bright strip from the ground to the sky, in the direction x.
    for (let row = 0; row < height; row++)
      data.fill(toHalfFloat(1), (row * width + 28) * 4, (row * width + 36) * 4);
    const light = (turn, way) =>
      readHarmonics(measureHarmonics({ data, width, height }, turn), way)[0];
    const quarter = MathUtils.degToRad(90);
    const ahead = light(0, { x: 1, y: 0, z: 0 });
    expect(ahead).toBeGreaterThan(light(0, { x: 0, y: 0, z: 1 }) * 2);
    // As scene.environmentRotation does it: a turn moves the picture towards smaller angles.
    expect(light(quarter, { x: 0, y: 0, z: -1 })).toBeCloseTo(ahead, 3);
  });
});

describe('the cheap reflections', () => {
  it('are only added where three.js has nothing', () => {
    const before = ShaderChunk.envmap_physical_pars_fragment;
    enableSimpleReflections();
    enableSimpleReflections();
    const after = ShaderChunk.envmap_physical_pars_fragment;
    const readFull = (code) => code.match(/textureCubeUV\([^;]*;/g);
    expect(readFull(after)).toEqual(readFull(before));
    expect(after.match(/textureLod/g)).toHaveLength(1);
    expect(ShaderLib.standard.uniforms.surroundingLight.value).toHaveLength(27);
  });

  it('get rougher with every smaller picture', () => {
    const roughness = [0, 1, 2, 3, 4, 5].map(getRoughness);
    expect(roughness[0]).toBe(0);
    expect(roughness.at(-1)).toBe(1);
    expect([...roughness].sort((a, b) => a - b)).toEqual(roughness);
    // The code in the shader finds the way back.
    roughness.forEach((value, size) => expect(5 * value * (2 - value)).toBeCloseTo(size));
  });
});
