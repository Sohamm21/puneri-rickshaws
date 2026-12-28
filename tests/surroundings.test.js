import { existsSync, readFileSync } from 'node:fs';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { describe, expect, it, vi } from 'vitest';
import { DAYLIGHT } from '../client/world/daylight.js';
import { createSurroundings } from '../client/world/surroundings.js';
import {
  balanceLight,
  createPlainPicture,
  getTurn,
  measureLight
} from '../client/world/surroundingsPicture.js';
import { TIMES_OF_DAY } from '../shared/timeOfDay.js';

const readPhoto = (name) => {
  const { buffer, byteOffset, byteLength } = readFileSync(
    `public/surroundings/${name}.hdr`
  );
  return new RGBELoader().parse(buffer.slice(byteOffset, byteOffset + byteLength));
};

// Surroundings whose photos arrive when the test says so.
function createFake() {
  const waiting = {};
  const shown = [];
  const plains = [];
  const load = vi.fn(
    (name) =>
      new Promise((resolve, reject) => {
        waiting[name] = { arrive: () => resolve(`${name} photo`), fail: reject };
      })
  );
  const surroundings = createSurroundings({
    load,
    createPlain(name) {
      const plain = { name, dispose: vi.fn() };
      plains.push(plain);
      return plain;
    },
    show: (light) => shown.push(light)
  });
  return { surroundings, load, waiting, shown, plains };
}

describe('the photo of the surroundings', () => {
  it('replaces the plain light once it is there, and is kept', async () => {
    const { surroundings, load, waiting, shown, plains } = createFake();
    const chosen = surroundings.choose('day');
    expect(shown).toEqual([plains[0]]);
    waiting.day.arrive();
    await chosen;
    expect(shown.at(-1)).toBe('day photo');
    expect(plains[0].dispose).toHaveBeenCalledOnce();
    await surroundings.choose('day');
    expect(load).toHaveBeenCalledOnce();
    expect(plains).toHaveLength(1);
  });

  it('is shown at once if it was prepared', async () => {
    const { surroundings, waiting, shown } = createFake();
    const prepared = surroundings.prepare('blue');
    waiting.blue.arrive();
    await prepared;
    surroundings.choose('blue');
    expect(shown).toEqual(['blue photo']);
  });

  it('is ignored if it comes after another time was chosen', async () => {
    const { surroundings, waiting, shown, plains } = createFake();
    const first = surroundings.choose('day');
    const second = surroundings.choose('blue');
    waiting.blue.arrive();
    await second;
    waiting.day.arrive();
    await first;
    expect(shown).toEqual([...plains, 'blue photo']);
    for (const plain of plains) expect(plain.dispose).toHaveBeenCalledOnce();
  });

  it('leaves the plain light if it fails, and is tried again later', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { surroundings, load, waiting, shown, plains } = createFake();
    const chosen = surroundings.choose('golden');
    waiting.golden.fail(new Error('offline'));
    await chosen;
    expect(shown).toEqual([plains[0]]);
    expect(plains[0].dispose).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    surroundings.choose('golden');
    expect(load).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('waits until nobody drives', async () => {
    const { surroundings, waiting, shown } = createFake();
    const chosen = surroundings.choose('day');
    surroundings.setHeld(true);
    waiting.day.arrive();
    await chosen;
    expect(shown).toHaveLength(1);
    surroundings.setHeld(false);
    expect(shown.at(-1)).toBe('day photo');
  });
});

describe('the light from the surroundings', () => {
  it.each(TIMES_OF_DAY)('has the wanted colour in the %s, photo or not', (name) => {
    expect(existsSync(`public/surroundings/${name}.hdr`)).toBe(true);
    const plain = createPlainPicture().image;
    const photo = readPhoto(name);
    // Another size would need other shaders, and stop the game for a moment.
    expect([photo.width, photo.height]).toEqual([plain.width, plain.height]);
    const { above, below } = DAYLIGHT[name].surroundings;
    for (const picture of [plain, photo]) {
      balanceLight(picture, { above, below });
      const light = measureLight(picture);
      for (let c = 0; c < 3; c++) {
        expect(light.above[c] / above[c]).toBeCloseTo(1, 1);
        expect(Math.abs(light.below[c] / below[c] - 1)).toBeLessThan(0.15);
      }
    }
  });

  it('is far weaker by day than the sun', () => {
    const { light, surroundings } = DAYLIGHT.day;
    // The sun's strength is given before it is spread out by a matt surface.
    const sunlight = (light.strength / Math.PI) * light.from.y;
    expect(sunlight / Math.max(...surroundings.above)).toBeGreaterThan(1.5);
  });

  it('is turned so that its sun is on our side', () => {
    // The middle of a picture shows the east, and a quarter further the south.
    expect(getTurn(0.5, { x: 1, z: 0 })).toBeCloseTo(0);
    expect(getTurn(0.75, { x: 1, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(getTurn(0.75, { x: 0, z: 1 })).toBeCloseTo(0);
  });
});
