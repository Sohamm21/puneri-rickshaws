import { describe, expect, it } from 'vitest';
import { createPotholeSamples } from '../client/audio/potholeSound.js';
import { createRandom } from '../shared/random.js';

describe('the thump of a pothole', () => {
  it('is full, short and ends in silence', () => {
    const samples = createPotholeSamples(22050, createRandom(3));
    const loudest = (part) => Math.max(...part.map(Math.abs));
    expect(loudest(samples)).toBeCloseTo(1);
    expect(loudest(samples.slice(0, 2205))).toBeCloseTo(1);
    expect(loudest(samples.slice(-1000))).toBeLessThan(0.02);
  });
});
