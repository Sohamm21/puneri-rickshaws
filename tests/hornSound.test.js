import { describe, expect, it } from 'vitest';
import { VOICES } from '../client/audio/hornSound.js';
import { HORNS } from '../shared/horns.js';

describe('horn sounds', () => {
  it('has a sound for every horn a player can choose', () => {
    expect(Object.keys(VOICES).sort()).toEqual(HORNS.map(({ id }) => id).sort());
  });
});
