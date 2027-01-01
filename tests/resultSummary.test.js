import { describe, expect, it } from 'vitest';
import { summarizeResult } from '../client/ui/resultSummary.js';
import { rankPlayers } from '../shared/match/ranking.js';

const PLAYERS = rankPlayers([
  { id: 'a', name: 'Raju', vehicle: 'auto', money: 320, trips: 4 },
  { id: 'b', name: 'Asha', vehicle: 'bike', money: 90, trips: 1 },
  { id: 'c', name: 'Mina', vehicle: 'bike', money: 80, trips: 2 }
]);
const createTeams = (winner, { reason = 'time', auto = 0.64, bike = 0.38 } = {}) => ({
  auto: { done: 320, target: 500, share: auto, gone: null },
  bike: { done: 3, target: 8, share: bike, gone: { money: 70, trips: 1 } },
  result: { winner, reason }
});

describe('the result on a phone', () => {
  it('says which team won and what that means for the player', () => {
    const teams = createTeams('auto');
    expect(summarizeResult(PLAYERS, teams, 'a')).toMatchObject({
      winner: 'auto',
      title: 'Autos win!',
      outcome: 'You won',
      place: 'You were alone in your team',
      facts: [
        { label: 'Money', value: '₹320' },
        { label: 'Trips', value: '4' }
      ]
    });
    const lost = summarizeResult(PLAYERS, teams, 'b');
    expect(lost).toMatchObject({
      outcome: 'You lost',
      place: 'You came 2nd of 2 in your team'
    });
    expect(lost.teams.map(({ id, percent }) => [id, percent])).toEqual([
      ['auto', '64%'],
      ['bike', '38%']
    ]);
  });

  it('names the best of each team, and everybody in groups', () => {
    const { best, groups } = summarizeResult(PLAYERS, createTeams('auto'), 'b');
    expect(best.map(({ name, score }) => [name, score])).toEqual([
      ['Raju', '₹320'],
      ['Mina', '2 trips']
    ]);
    expect(groups[1].players.map(({ name, isMe }) => [name, isMe])).toEqual([
      ['Mina', false],
      ['Asha', true],
      ['Left early', false]
    ]);
  });

  it('puts the winner first who only had to stay, and says why', () => {
    const result = summarizeResult(PLAYERS, createTeams('bike', { reason: 'gone' }), 'b');
    expect(result.teams[0]).toMatchObject({ id: 'bike', isLeader: true });
    expect(result.outcome).toBe('You won. All Autos left');
  });

  it('has nobody stronger in a draw', () => {
    const result = summarizeResult(
      PLAYERS,
      createTeams(null, { auto: 0.5, bike: 0.5 }),
      'a'
    );
    expect(result.title).toMatch(/draw/);
    expect(result.outcome).toMatch(/level/);
    expect(result.teams.some(({ isLeader }) => isLeader)).toBe(false);
  });

  it('names the winner and the best three without teams', () => {
    const many = rankPlayers([...PLAYERS, { id: 'd', name: 'Om', money: 0, trips: 0 }]);
    const lost = summarizeResult(many, null, 'c');
    expect(lost).toMatchObject({
      title: 'Raju won',
      outcome: 'You lost',
      place: 'You came 3rd of 4'
    });
    expect(lost.best.map(({ name }) => name)).toEqual(['Raju', 'Asha', 'Mina']);
    expect(lost.groups[0].players).toHaveLength(4);
    expect(summarizeResult(many, null, 'a')).toMatchObject({
      title: 'You won!',
      outcome: ''
    });
  });

  it('shares the first place, and compares nobody alone', () => {
    const level = rankPlayers(PLAYERS.map((one) => ({ ...one, money: 50, trips: 1 })));
    const result = summarizeResult(level, null, 'b');
    expect(result.title).toMatch(/draw/);
    expect(result.outcome).toMatch(/share/);
    const one = { ...PLAYERS[0], refused: 2, potholes: 5 };
    expect(summarizeResult([one], null, 'a')).toMatchObject({
      title: 'Time is up',
      groups: []
    });
    // The goal has already said how many trips.
    const { facts } = summarizeResult([one], null, 'a', { kind: 'trips' });
    expect(facts.map(({ label, value }) => [label, value])).toEqual([
      ['Money', '₹320'],
      ['Refused', '2'],
      ['Potholes', '5']
    ]);
  });
});
