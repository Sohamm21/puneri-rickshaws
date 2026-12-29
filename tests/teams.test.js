import { describe, expect, it } from 'vitest';
import { describeTeams } from '../client/ui/teamLines.js';
import { cleanMode, MODES } from '../shared/modes.js';
import { createRandom } from '../shared/random.js';
import { canChangeMode, PHASES } from '../shared/room.js';
import { drawVehicles } from '../shared/teams.js';

// So many players, of whom the first `awayCount` have lost the connection.
const createPlayers = (count, awayCount = 0) =>
  Array.from({ length: count }, (_, i) => [`p${i}`, { isConnected: i >= awayCount }]);
const countBikes = (vehicles) => vehicles.filter((vehicle) => vehicle === 'bike').length;

describe('drawing the teams', () => {
  it.each([
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
    [6, 3]
  ])('gives %i players %i bikes', (count, bikes) => {
    for (let seed = 1; seed < 30; seed++) {
      const drawn = drawVehicles('mafia', createPlayers(count), createRandom(seed));
      expect(drawn.size).toBe(count);
      expect(countBikes([...drawn.values()])).toBe(bikes);
    }
  });

  it('is by chance, so everybody gets both in the long run', () => {
    const random = createRandom(5);
    const bikes = { p0: 0, p1: 0, p2: 0, p3: 0 };
    for (let i = 0; i < 400; i++) {
      for (const [id, vehicle] of drawVehicles('mafia', createPlayers(4), random))
        if (vehicle === 'bike') bikes[id]++;
    }
    for (const count of Object.values(bikes)) {
      expect(count).toBeGreaterThan(150);
      expect(count).toBeLessThan(250);
    }
  });

  it('is also fair among those who are there, if somebody has lost the connection', () => {
    for (let seed = 1; seed < 30; seed++) {
      const drawn = drawVehicles('mafia', createPlayers(5, 2), createRandom(seed));
      expect(countBikes([...drawn.values()])).toBe(3);
      expect(countBikes(['p2', 'p3', 'p4'].map((id) => drawn.get(id)))).toBe(2);
    }
  });

  it('gives everybody an auto in the usual mode', () => {
    const drawn = drawVehicles('autos', createPlayers(6), Math.random);
    expect(countBikes([...drawn.values()])).toBe(0);
  });
});

describe('the mode of a room', () => {
  it('is the usual one for anything unknown', () => {
    for (const { id } of MODES) expect(cleanMode(id)).toBe(id);
    for (const bad of [undefined, null, 'tanks', {}])
      expect(cleanMode(bad)).toBe('autos');
  });

  it('can only be changed by the host, in the lobby', () => {
    const lobby = { hostId: 'a', phase: PHASES.lobby };
    expect(canChangeMode(lobby, 'a')).toBe(true);
    expect(canChangeMode(lobby, 'b')).toBe(false);
    expect(canChangeMode({ ...lobby, phase: PHASES.loading }, 'a')).toBe(false);
  });
});

describe('the teams on the loading screen', () => {
  const room = {
    mode: 'mafia',
    myId: 'b',
    players: [
      { id: 'a', name: 'Raju', vehicle: 'auto' },
      { id: 'b', name: 'Asha', vehicle: 'bike' },
      { id: 'c', name: 'Mina', vehicle: 'bike' }
    ]
  };

  it('start with that of the player', () => {
    expect(describeTeams(room)).toEqual([
      { title: 'Your team: Bikes', names: 'You, Mina' },
      { title: 'Against: Autos', names: 'Raju' }
    ]);
    expect(describeTeams({ ...room, mode: 'autos' })).toEqual([]);
    expect(describeTeams(null)).toEqual([]);
  });
});
