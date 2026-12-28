import { describe, expect, it } from 'vitest';
import { describeSkid } from '../client/audio/skidSound.js';

describe('the sound of sliding tyres', () => {
  it('is silent while they roll or stand still', () => {
    expect(describeSkid(0, 14)).toMatchObject({ squeal: 0, rub: 0 });
    expect(describeSkid(1, 0)).toMatchObject({ squeal: 0, rub: 0 });
  });

  it('only rubs at first, and squeals louder and higher the more they slide', () => {
    expect(describeSkid(0.2, 10).squeal).toBe(0);
    expect(describeSkid(0.2, 10).rub).toBeGreaterThan(0);
    const [little, much] = [describeSkid(0.5, 6), describeSkid(1, 12)];
    expect(much.squeal).toBeGreaterThan(little.squeal);
    expect(much.pitch).toBeGreaterThan(little.pitch);
  });
});
