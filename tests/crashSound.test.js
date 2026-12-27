import { describe, expect, it } from 'vitest';
import { createCrashSamples } from '../client/audio/crashSound.js';
import { createRandom } from '../shared/random.js';

const RATE = 22050;

describe('the clatter of a falling scooter', () => {
  const samples = createCrashSamples(RATE, createRandom(3));

  // Average loudness between two moments, in seconds.
  function getLoudness(from, to) {
    const part = samples.slice(from * RATE, to * RATE);
    return Math.sqrt(part.reduce((sum, sample) => sum + sample ** 2, 0) / part.length);
  }

  it('is as loud as it can be without distorting', () => {
    const peak = Math.max(...samples.map(Math.abs));
    expect(peak).toBeCloseTo(1);
  });

  it('starts with a hard knock, rattles, and ends in silence', () => {
    expect(getLoudness(0, 0.06)).toBeGreaterThan(2 * getLoudness(0.2, 0.4));
    expect(getLoudness(0.2, 0.4)).toBeGreaterThan(getLoudness(0.6, 0.8));
    expect(Math.abs(samples.at(-1))).toBeLessThan(0.001);
  });
});
