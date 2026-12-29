import { describe, expect, it } from 'vitest';
import { cleanPlate, makePlate, PLATE_LENGTH } from '../shared/numberPlates.js';

describe('number plates', () => {
  it('tidies what somebody typed', () => {
    expect(cleanPlate('  ab--1234 ')).toBe('AB 1234');
    expect(cleanPlate('bhau 007 number one')).toBe('BHAU 007');
    expect(cleanPlate('भाऊ १२')).toBe('भाऊ १२');
  });

  it('is empty if nothing is left to paint', () => {
    for (const text of ['', ' - ', '<>', null, 12, { bad: true }]) {
      expect(cleanPlate(text)).toBe('');
    }
  });

  it('makes up plates that need no tidying', () => {
    for (const share of [0, 0.5, 0.9999]) {
      const plate = makePlate(() => share);
      expect(plate).toMatch(/^[A-Z]{2} \d{4}$/);
      expect(plate).not.toMatch(/0000$/);
      expect(plate.length).toBeLessThanOrEqual(PLATE_LENGTH);
      expect(cleanPlate(plate)).toBe(plate);
    }
  });
});
