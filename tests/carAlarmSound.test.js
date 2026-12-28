import { describe, expect, it } from 'vitest';
import { createAlarmSamples } from '../client/audio/carAlarmSound.js';

const RATE = 22050;

describe('the alarm of a parked car', () => {
  const samples = createAlarmSamples(RATE);
  const getPeak = (from, to) =>
    Math.max(...samples.slice(from * RATE, to * RATE).map(Math.abs));

  it('is a siren followed by separate pips', () => {
    expect(getPeak(0.5, 0.6)).toBeGreaterThan(0.5);
    expect(getPeak(2.05, 2.1)).toBeGreaterThan(0.5);
    expect(getPeak(2.16, 2.24)).toBe(0);
  });

  it('can be repeated without a click', () => {
    expect(Math.abs(samples[0])).toBeLessThan(0.1);
    expect(Math.abs(samples.at(-1))).toBeLessThan(0.1);
  });
});
