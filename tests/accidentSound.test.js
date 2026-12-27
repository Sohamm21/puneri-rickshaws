import { describe, expect, it } from 'vitest';
import { createAccidentSamples } from '../client/audio/accidentSound.js';
import { createRandom } from '../shared/random.js';

const RATE = 22050;

describe('the bang of an accident', () => {
  // Average loudness between two moments, in seconds.
  function getLoudness(samples, from, to) {
    const part = samples.slice(from * RATE, to * RATE);
    return Math.sqrt(part.reduce((sum, sample) => sum + sample ** 2, 0) / part.length);
  }

  it.each([true, false])('is a bang that dies away (scooter: %s)', (isScooter) => {
    const samples = createAccidentSamples(RATE, createRandom(5), { isScooter });
    expect(Math.max(...samples.map(Math.abs))).toBeCloseTo(1);
    expect(getLoudness(samples, 0, 0.08)).toBeGreaterThan(
      3 * getLoudness(samples, 0.45, 0.7)
    );
    expect(Math.abs(samples.at(-1))).toBeLessThan(0.001);
  });

  it('goes on with a scrape only for a scooter', () => {
    const [scooter, car] = [true, false].map((isScooter) =>
      createAccidentSamples(RATE, createRandom(5), { isScooter })
    );
    expect(getLoudness(scooter, 0.5, 0.75)).toBeGreaterThan(
      4 * getLoudness(car, 0.5, 0.75)
    );
  });
});
