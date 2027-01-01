import { describe, expect, it } from 'vitest';
import { describeAwards } from '../client/ui/awardList.js';
import { describeNews } from '../client/ui/roomNews.js';
import { AWARDS } from '../shared/config.js';
import { giveAwards } from '../shared/match/awards.js';

const createDriver = (id, { trips = 1, refused = 0, potholes = 0, ...counts } = {}) => ({
  id,
  trips,
  refused,
  potholes,
  counts
});

describe('the awards after a match', () => {
  it('give each player one, and each award to whoever did it most', () => {
    const drivers = [
      createDriver('a', { potholes: 12, crashes: 4 }),
      createDriver('b', { potholes: 9, crashes: 3 }),
      createDriver('c'),
      createDriver('d', { trips: 0, honks: 5 })
    ];
    expect(giveAwards(drivers)).toEqual([
      { id: 'a', award: 'potholes', count: 12 },
      { id: 'b', award: 'crashes', count: 3 },
      { id: 'c', award: 'nothing', count: 1 },
      { id: 'd', award: 'noTrips', count: 0 }
    ]);
  });

  it('have words for every award', () => {
    const names = [...Object.keys(AWARDS), 'nothing', 'noTrips'];
    const awards = names.map((award) => ({ id: award, award, count: 2 }));
    const shown = [...describeAwards(awards).values()];
    expect(shown).toHaveLength(names.length);
    for (const { title, reason } of shown) expect(title && reason).toBeTruthy();
    expect(new Set(shown.map(({ title }) => title)).size).toBe(names.length);
  });

  it('leave out an award that the page does not know', () => {
    expect(describeAwards([{ id: 'a', award: 'newer', count: 1 }]).size).toBe(0);
  });
});

describe('the news of the room', () => {
  const REASONS = [
    ...['ranOver', 'knockdown', 'potholes', 'crash', 'late', 'smoke', 'gutka', 'fall'],
    ...['horn', 'rivalHorn']
  ];

  it('have a name in every line', () => {
    for (const news of REASONS) {
      for (const share of [0, 0.99]) {
        const words = describeNews({ news, name: 'Raju', by: 'Asha' }, () => share);
        expect(words).toContain('Raju');
        expect(words).not.toMatch(/undefined|null/);
        if (news === 'rivalHorn') expect(words).toContain('Asha');
      }
    }
    expect(describeNews({ news: 'newer', name: 'Raju' })).toBeNull();
  });
});
