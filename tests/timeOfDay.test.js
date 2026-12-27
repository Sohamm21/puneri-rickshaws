import { MeshStandardMaterial, Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { getNightfallFor, keepDark, setNightfall } from '../client/world/nightfall.js';
import { cleanTimeOfDay, pickTimeOfDay, TIMES_OF_DAY } from '../shared/timeOfDay.js';

describe('time of day', () => {
  it('can be any of them, but never the last one again', () => {
    const spins = [0, 0.4, 0.7, 0.999];
    expect(new Set(spins.map((spin) => pickTimeOfDay(null, () => spin)))).toEqual(
      new Set(TIMES_OF_DAY)
    );
    for (const last of TIMES_OF_DAY) {
      const picked = spins.map((spin) => pickTimeOfDay(last, () => spin));
      expect(picked).not.toContain(last);
      expect(new Set(picked).size).toBe(2);
    }
  });

  it('is daytime if the server sends something unknown', () => {
    expect(cleanTimeOfDay('blue')).toBe('blue');
    expect(cleanTimeOfDay(undefined)).toBe('day');
  });
});

describe('nightfall', () => {
  it('lights lamps, but not those of parked vehicles', () => {
    const [driving, parked] = [new MeshStandardMaterial(), new MeshStandardMaterial()];
    keepDark(new Group().add(new Mesh(undefined, parked)));
    setNightfall(1);
    expect(getNightfallFor(driving).value).toBe(1);
    expect(getNightfallFor(parked).value).toBe(0);
    setNightfall(0);
  });
});
