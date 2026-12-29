import { describe, expect, it } from 'vitest';
import { listAvailableHorns, pickHorn } from '../client/audio/availableHorns.js';
import { DEFAULT_HORN, HORNS } from '../shared/horns.js';

describe('the horns to choose from', () => {
  it('leaves out private recordings online', () => {
    const online = listAvailableHorns(false).map(({ id }) => id);
    expect(online).toEqual(['trumpet', 'truck', 'funny', 'meme']);
    expect(listAvailableHorns(true)).toEqual(HORNS);
  });

  it('starts with the usual horn, also for one that is no longer there', () => {
    const online = listAvailableHorns(false);
    expect(pickHorn('truck', online)).toBe('truck');
    expect(pickHorn('hato', online)).toBe(DEFAULT_HORN);
    expect(pickHorn(undefined, online)).toBe(DEFAULT_HORN);
  });
});
