import { describe, expect, it } from 'vitest';
import { describeRanking, describeTeamRace } from '../client/ui/standings.js';
import { rankPlayers } from '../shared/match/ranking.js';

const player = (id, vehicle, money = 0, trips = 0) => ({
  id,
  name: id.toUpperCase(),
  vehicle,
  money,
  trips
});
const team = (done, target) => ({ done, target, share: done / target, gone: null });
// The board for the auto driver a against the bikers b and c.
const race = (auto, bike, { me = 'a', players } = {}) =>
  describeTeamRace(
    {
      players: players ?? [
        player('a', 'auto', auto),
        player('b', 'bike', 40, 0),
        player('c', 'bike', 90, bike)
      ],
      teams: { auto: team(auto, 500), bike: team(bike, 8) }
    },
    me
  );

describe('the board of two teams', () => {
  it('has no leader before anybody scores, and the own team on top', () => {
    const { leader, headline, between, teams } = race(0, 0, { me: 'b' });
    expect([leader, headline, between]).toEqual([null, ['Level'], '']);
    expect(teams.map(({ id, isOwn }) => [id, isOwn])).toEqual([
      ['bike', true],
      ['auto', false]
    ]);
    expect(teams.flatMap(({ players }) => players).some((one) => one.hasCrown)).toBe(
      false
    );
  });

  it('compares rupees and trips in percent, and has the leader on top', () => {
    const bikes = race(100, 3);
    expect(bikes).toMatchObject({ headline: ['Bikes', 'lead'], between: 'by 18%' });
    expect(bikes.teams[0]).toMatchObject({
      id: 'bike',
      percent: '38%',
      score: '3 / 8 trips',
      isLeader: true,
      isOwn: false
    });
    const autos = race(400, 3);
    expect(autos).toMatchObject({ leader: 'auto', headline: ['Autos', 'lead'] });
    expect(autos.teams.map(({ id }) => id)).toEqual(['auto', 'bike']);
  });

  it('is level again with equal shares, and shows a tiny lead', () => {
    expect(race(250, 4)).toMatchObject({
      leader: null,
      headline: ['Level'],
      between: ''
    });
    const tiny = race(251, 4);
    expect(tiny).toMatchObject({ leader: 'auto', between: 'by 0.2%' });
    expect(tiny.teams.map(({ percent }) => percent)).toEqual(['50.2%', '50.0%']);
  });

  it('sorts each team by what counts for it, with a crown for the best', () => {
    const players = [
      player('a', 'auto', 80, 5),
      player('b', 'bike', 300, 1),
      player('c', 'bike', 100, 2),
      player('d', 'bike', 0, 2),
      player('e', 'auto', 120, 1)
    ];
    const { teams } = race(200, 5, { players });
    expect(
      teams.map((one) =>
        one.players.map(({ id, hasCrown }) => id + (hasCrown ? '*' : ''))
      )
    ).toEqual([
      ['c*', 'd*', 'b'],
      ['e*', 'a']
    ]);
    expect(teams[1].players[1]).toMatchObject({ isMe: true, score: '₹80' });
  });
});

describe('the board without teams', () => {
  const rank = (...money) =>
    rankPlayers(money.map((amount, i) => player('abcdef'[i], 'auto', amount, 1)));

  it('has no leader and no crown while everybody has nothing', () => {
    const board = describeRanking(rank(0, 0, 0), 'a');
    expect(board.players.every(({ isAway }) => isAway === false)).toBe(true);
    expect(board).toMatchObject({ leader: null, headline: ['Level'], between: '' });
    expect(board.players.map(({ rank: place }) => place)).toEqual([1, 1, 1]);
    expect(board.players.some(({ hasCrown }) => hasCrown)).toBe(false);
  });

  it('says who leads, and how far the player is behind or ahead', () => {
    const players = rank(80, 1200, 80);
    const mine = describeRanking(players, 'a');
    expect(mine).toMatchObject({
      headline: ['B', 'leads'],
      between: 'You are ₹1,120 behind'
    });
    expect(mine.players.map((one) => [one.id, one.rank, one.hasCrown])).toEqual([
      ['b', 1, true],
      ['a', 2, false],
      ['c', 2, false]
    ]);
    expect(describeRanking(players, 'b')).toMatchObject({
      leader: 'b',
      headline: ['You', 'lead'],
      between: 'You are ₹1,120 ahead'
    });
  });

  it('shares the crown between equals', () => {
    const board = describeRanking(rank(90, 90, 10), 'c');
    expect(board).toMatchObject({
      leader: null,
      headline: ['Level'],
      between: 'You are ₹80 behind'
    });
    expect(board.players.map(({ hasCrown }) => hasCrown)).toEqual([true, true, false]);
  });
});
