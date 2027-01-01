import { describe, expect, it } from 'vitest';
import { describeEvent, getTone } from '../client/ui/matchLines.js';
import { describeScore } from '../client/ui/teamNames.js';
import { describeTeamResult, listTeams } from '../client/ui/teamResult.js';

const PLAYERS = [
  { id: 'a', name: 'Raju', vehicle: 'auto', money: 320, trips: 3 },
  { id: 'b', name: 'Asha', vehicle: 'bike', money: 90, trips: 1 },
  { id: 'c', name: 'Mina', vehicle: 'bike', money: 80, trips: 2 }
];
const createTeams = (winner, reason) => ({
  auto: { done: 1320, target: 1500, share: 0.88, gone: { money: 1000, trips: 9 } },
  bike: { done: 3, target: 8, share: 0.375, gone: null },
  result: { winner, reason }
});

describe('the words about the teams', () => {
  it('give the scores as money and as trips', () => {
    const { auto, bike } = createTeams(null, 'time');
    expect(describeScore('auto', auto)).toBe('₹1,320 / ₹1,500');
    expect(describeScore('bike', bike)).toBe('3 / 8 trips');
  });

  it('say which team won and why', () => {
    const describeIt = (...how) => describeTeamResult(createTeams(...how), 'auto');
    expect(describeIt('auto', 'time').title).toBe('Autos win!');
    expect(describeIt('auto', 'time').reason).toMatch(/Autos got 88%.*Bikes 38%/);
    expect(describeIt('bike', 'target').reason).toMatch(/target: 3 \/ 8 trips/);
    expect(describeIt('bike', 'gone').reason).toMatch(/left of the Autos/);
    expect(describeIt(null, 'time').title).toMatch(/draw/);
    for (const winner of ['auto', 'bike', null])
      expect(describeIt(winner, 'time').line).toBeTruthy();
  });

  it('put the winners first at the end', () => {
    const [first, second] = listTeams(PLAYERS, createTeams('auto', 'time'), 'b');
    expect(first).toMatchObject({ isOwn: false, gone: { money: 1000 } });
    expect(second.players.map(({ name }) => name)).toEqual(['Mina', 'Asha']);
  });

  it('exist for everything that smoke and teams do', () => {
    expect(describeEvent({ type: 'smoked', mood: null })).toMatch(/can’t see a thing\.$/);
    expect(describeEvent({ type: 'smoked', mood: 70 })).toMatch(/coughing/);
    expect(describeEvent({ type: 'smoked', mood: 10 })).toMatch(/One more/);
    expect(describeEvent({ type: 'smokeHit', name: 'Raju' })).toMatch(/Raju/);
    expect(describeEvent({ type: 'cancelled', reason: 'smoke' })).toMatch(/cloud/);
    for (const team of ['auto', 'bike'])
      for (const isOwn of [true, false])
        expect(describeEvent({ type: 'teamClose', team, isOwn })).toMatch(/win/);
  });

  it('are good, bad or plain for the player', () => {
    expect(getTone({ type: 'paid' })).toBe('good');
    expect(getTone({ type: 'cancelled' })).toBe('bad');
    expect(getTone({ type: 'left' })).toBe('plain');
    expect(getTone({ type: 'teamClose', isOwn: true })).toBe('good');
    expect(getTone({ type: 'teamClose', isOwn: false })).toBe('bad');
  });
});
