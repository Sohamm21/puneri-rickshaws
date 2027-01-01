import { describe, expect, it } from 'vitest';
import { describeSeries } from '../client/ui/seriesLines.js';
import { SERIES } from '../shared/config.js';
import { countWins, findWinners, startNextSeries } from '../shared/series.js';

const seat = () => ({ wins: 0, isChampion: false });
const createRoom = (...ids) => new Map(ids.map((id) => [id, seat()]));
const list = (room) => [...room].map(([id, player]) => ({ name: id, ...player }));

describe('who wins a match', () => {
  const a = { id: 'a', rank: 1, money: 90, vehicle: 'auto' };
  const b = { id: 'b', rank: 2, money: 40, vehicle: 'bike' };

  it('is whoever made the most, but nobody in a draw, without money or alone', () => {
    expect(findWinners({ players: [a, b] })).toEqual(['a']);
    expect(findWinners({ players: [a, { ...b, rank: 1 }] })).toEqual([]);
    expect(findWinners({ players: [{ ...a, money: 0 }, b] })).toEqual([]);
    expect(findWinners({ players: [a] })).toEqual([]);
  });

  it('is the whole team with teams', () => {
    const players = [a, b, { ...b, id: 'c' }];
    const teams = (winner) => ({ result: { winner } });
    expect(findWinners({ players, teams: teams('bike') })).toEqual(['b', 'c']);
    expect(findWinners({ players, teams: teams(null) })).toEqual([]);
  });
});

describe('the series of a room', () => {
  it('gives the title to the first with enough wins, until somebody else has it', () => {
    const room = createRoom('a', 'b');
    countWins(room, ['a']);
    expect(describeSeries(list(room))).toMatch(/^a 1 win\./);
    for (let i = 1; i < SERIES.wins; i++) countWins(room, ['a']);
    expect(room.get('a').isChampion).toBe(true);
    expect(describeSeries(list(room))).toContain(SERIES.plate);
    startNextSeries(room);
    expect(room.get('a')).toEqual({ wins: 0, isChampion: true });
    for (let i = 0; i < SERIES.wins; i++) countWins(room, ['b', 'gone']);
    expect(list(room).map(({ isChampion }) => isChampion)).toEqual([false, true]);
  });

  it('goes on counting between matches, and says nothing before the first win', () => {
    const room = createRoom('a', 'b');
    countWins(room, []);
    expect(describeSeries(list(room))).toBe('');
    countWins(room, ['b']);
    startNextSeries(room);
    expect(room.get('b').wins).toBe(1);
    countWins(room, ['a']);
    expect(describeSeries(list(room))).toMatch(/^a and b: 1 win each\./);
  });
});
