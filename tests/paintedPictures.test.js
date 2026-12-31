import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { joinPicture, splitPicture } from '../client/paintedPictures.js';
import { getPicturePath, PICTURE_FILES, unpackPicture } from '../tools/pictureFiles.js';

const ADVICE = 'has changed. Run `npm run paint-pictures` and commit public/painted/.';
const MOST_BYTES = 2_000_000;
// Another processor may round the last digit differently.
const ROUNDING = 1;

function getLargestDifference(one, other) {
  let most = 0;
  for (let i = 0; i < one.length; i++) {
    most = Math.max(most, Math.abs(one[i] - other[i]));
  }
  return most;
}

describe('the pictures that are painted ahead', () => {
  it.each(PICTURE_FILES)(
    '$name is what would be painted now',
    async ({ name, mark, paint }) => {
      const saved = unpackPicture(await readFile(getPicturePath(name)), mark);
      const advice = `${name} ${ADVICE}`;
      expect(saved, advice).not.toBeNull();
      const { width, height, layers } = paint();
      expect([saved.width, saved.height], advice).toEqual([width, height]);
      expect(saved.layers, advice).toHaveLength(layers.length);
      layers.forEach((layer, i) => {
        const difference = getLargestDifference(layer, saved.layers[i]);
        expect(difference, advice).toBeLessThanOrEqual(ROUNDING);
      });
    }
  );

  it('stay small enough for a phone', async () => {
    const files = await Promise.all(
      PICTURE_FILES.map(({ name }) => readFile(getPicturePath(name)))
    );
    expect(files.reduce((sum, { length }) => sum + length, 0)).toBeLessThan(MOST_BYTES);
  });
});

describe('a packed picture', () => {
  const fill = (step) =>
    Uint8Array.from({ length: 3 * 5 * 4 }, (_, i) => (i * step) % 256);
  const picture = { width: 3, height: 5, layers: [fill(77), fill(201)] };

  it.each([0, 1, 2, 3])('gives back every byte, stored as %i', (colourLayers) => {
    expect(splitPicture(joinPicture(picture, 42, colourLayers), 42)).toEqual(picture);
  });

  it('is refused with another mark or when it is cut off', () => {
    const bytes = joinPicture(picture, 42, 1);
    expect(splitPicture(bytes, 43)).toBeNull();
    expect(splitPicture(bytes.subarray(0, bytes.length - 1), 42)).toBeNull();
    expect(splitPicture(new Uint8Array(3), 42)).toBeNull();
  });
});
