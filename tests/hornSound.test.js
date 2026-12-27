import { describe, expect, it } from 'vitest';
import { RECORDINGS } from '../client/audio/hornRecordings.js';
import { HORNS } from '../shared/horns.js';

describe('horn sounds', () => {
  it('has a sound for every horn a player can choose', () => {
    expect(Object.keys(RECORDINGS).sort()).toEqual(HORNS.map(({ id }) => id).sort());
  });
});
