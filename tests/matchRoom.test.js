import { ColyseusSDK } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { describeError } from '../client/network/roomConnection.js';
import { createGameServer } from '../server/createGameServer.js';
import { ROOM } from '../shared/config.js';
import { PHASES } from '../shared/room.js';
import { DEFAULT_HORN } from '../shared/horns.js';
import { TIMES_OF_DAY } from '../shared/timeOfDay.js';

// Away from the usual port, so a running game does not get in the way.
const PORT = 2599;

describe('match room', () => {
  const server = createGameServer({ gracefullyShutdown: false });
  const client = new ColyseusSDK(`http://127.0.0.1:${PORT}`);

  beforeAll(() => server.listen(PORT));
  afterAll(() => server.gracefullyShutdown(false));

  const open = (name = 'Raju') => client.create('match', { name, horn: 'truck' });
  const join = (room, name = 'Asha') => client.joinById(room.roomId, { name });
  const getNames = (room) => [...room.state.players.values()].map(({ name }) => name);

  it('lets a friend join with the code, and shows both everybody', async () => {
    const host = await open();
    expect(host.roomId).toMatch(/^[A-Z]{4}$/);
    const friend = await join(host);
    await vi.waitFor(() => {
      expect(getNames(host)).toEqual(['Raju', 'Asha']);
      expect(getNames(friend)).toEqual(['Raju', 'Asha']);
    });
    expect(TIMES_OF_DAY).toContain(host.state.timeOfDay);
    expect(friend.state.timeOfDay).toBe(host.state.timeOfDay);
    expect(friend.state.hostId).toBe(host.sessionId);
    expect(friend.state.players.get(host.sessionId).horn).toBe('truck');
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('starts only when the host says so, then takes nobody else', async () => {
    const host = await open();
    host.send('start');
    const friend = await join(host);
    friend.send('start');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(friend.state.phase).toBe(PHASES.lobby);

    host.send('start');
    await vi.waitFor(() => expect(friend.state.phase).toBe(PHASES.driving));
    const error = await join(host).catch((reason) => reason);
    expect(describeError(error, 'ABCD')).toMatch(/full or already driving/);
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('hands the room over when the host leaves', async () => {
    const host = await open();
    const friend = await join(host);
    await host.leave();
    await vi.waitFor(() => expect(friend.state.hostId).toBe(friend.sessionId));
    expect(getNames(friend)).toEqual(['Asha']);
    await friend.leave();
  });

  it('turns the seventh player away, and anyone with a wrong code', async () => {
    const host = await open();
    const friends = [];
    while (friends.length < ROOM.maxPlayers - 1) friends.push(await join(host));
    const full = await join(host).catch((reason) => reason);
    expect(describeError(full, 'ABCD')).toMatch(/full/);
    const wrong = await client.joinById('ZZZZ', {}).catch((reason) => reason);
    expect(describeError(wrong, 'ZZZZ')).toMatch(/no room ZZZZ/);
    await Promise.all([host, ...friends].map((room) => room.leave()));
  });

  it('never trusts what a page sends', async () => {
    const host = await client.create('match', { name: '  ', horn: { bad: true } });
    await vi.waitFor(() => expect(getNames(host)).toEqual(['Rickshawala']));
    expect(host.state.players.get(host.sessionId).horn).toBe(DEFAULT_HORN);
    await host.leave();
  });
});
