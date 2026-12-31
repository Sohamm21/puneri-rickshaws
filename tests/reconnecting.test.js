import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { matchMaker } from '@colyseus/core';
import { joinRoom, openRoom, returnToRoom } from '../client/network/roomConnection.js';
import { createGameServer } from '../server/createGameServer.js';
import { LINE, ROOM } from '../shared/config.js';
import { unpackMove } from '../shared/moves.js';
import { PHASES } from '../shared/room.js';
import { createBadLine } from './badLine.js';

const SERVER_PORT = 2597;
const LINE_PORT = 2598;
const waitFor = (check) => vi.waitFor(check, { timeout: 15_000 });
const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));

describe('a bad line', () => {
  const usual = { room: { ...ROOM }, line: { ...LINE } };
  let server;
  let line;

  beforeAll(async () => {
    // Everything happens in fewer seconds than on a real phone.
    Object.assign(ROOM, {
      reconnectTime: 1.5,
      awayTime: 0.4,
      reconnectPause: 0.2,
      reconnectTryTime: 1,
      serverPort: LINE_PORT
    });
    Object.assign(LINE, {
      checkPause: 0.05,
      askPause: 0.2,
      slow: { silence: 0.5, answer: 0.3, calm: 0.3 },
      leastNotice: 0.1,
      holdMovesAfter: 0.3,
      deadAfter: 1.2
    });
    vi.stubGlobal('window', { location: { protocol: 'http:', hostname: '127.0.0.1' } });
    server = createGameServer({ gracefullyShutdown: false });
    line = createBadLine(SERVER_PORT);
    await Promise.all([server.listen(SERVER_PORT), line.listen(LINE_PORT)]);
  });
  afterAll(async () => {
    line.close();
    await server.gracefullyShutdown(false);
    Object.assign(ROOM, usual.room);
    Object.assign(LINE, usual.line);
    vi.unstubAllGlobals();
  });

  // Somebody in a room, with all that their page hears. `onGoodLine` keeps them away from the bad one.
  const enter = async (enterWith, onGoodLine) => {
    ROOM.serverPort = onGoodLine ? SERVER_PORT : LINE_PORT;
    const lines = [];
    const options = {
      signal: new AbortController().signal,
      onSlow: vi.fn(),
      onChange: vi.fn((state) => {
        if (lines.at(-1) !== state.line) lines.push(state.line);
      }),
      onRivals: vi.fn(),
      onMatch: vi.fn(),
      onMatchEvent: vi.fn(),
      onClosed: vi.fn()
    };
    const room = await enterWith(options);
    const see = () => options.onChange.mock.lastCall[0];
    const getEvents = () => options.onMatchEvent.mock.calls.map(([{ type }]) => type);
    const seeOther = () => see().players.find(({ id }) => id !== see().myId);
    return { ...options, room, lines, see, getEvents, seeOther };
  };

  // One player whose line can go bad, who is the host, and a friend with a good one, both driving.
  async function startDriving() {
    const phone = await enter((options) => openRoom({ name: 'Raju' }, options), false);
    const { code } = phone.room.getSeat();
    const friend = await enter(
      (options) => joinRoom(code, { name: 'Asha' }, options),
      true
    );
    await waitFor(() => expect(phone.see().players).toHaveLength(2));
    for (const { room } of [phone, friend]) room.setReady('money');
    phone.room.start();
    await waitFor(() => expect(friend.see().phase).toBe(PHASES.driving));
    await waitFor(() => expect(phone.onMatch).toHaveBeenCalled());
    return { phone, friend, code };
  }
  const leaveAll = async (...players) => {
    for (const { room } of players) room.leave();
    await pause(100);
  };

  it('is shown while it is slow, and nobody is thrown out', async () => {
    const { phone, friend } = await startDriving();
    line.delay = 250;
    await waitFor(() => expect(phone.see().line).toBe('slow'));
    await pause(500);
    expect(friend.seeOther().isConnected).toBe(true);
    line.delay = 0;
    await waitFor(() => expect(phone.see().line).toBe('good'));
    expect(phone.lines).toEqual(['good', 'slow', 'good']);
    await leaveAll(phone, friend);
  });

  it('keeps the seat in a match for longer than in the lobby, and tells the others', async () => {
    const { phone, friend } = await startDriving();
    const rival = () => friend.onRivals.mock.lastCall[0][0];
    const before = unpackMove(rival().move);
    line.isStuck = true;
    line.cut();
    await waitFor(() => expect(friend.seeOther().isConnected).toBe(false));
    // Somebody else can go on afterwards, and nobody runs into an empty vehicle.
    expect(friend.see().hostId).toBe(friend.see().myId);
    await waitFor(() => expect(rival().isOnStreet).toBe(false));
    await waitFor(() => expect(phone.see().line).toBe('lost'));
    await pause(ROOM.reconnectTime * 1000 + 500);
    expect(friend.see().players).toHaveLength(2);

    phone.onMatch.mockClear();
    line.isStuck = false;
    await waitFor(() => expect(phone.see().line).toBe('good'));
    await waitFor(() => expect(friend.seeOther().isConnected).toBe(true));
    await waitFor(() => expect(friend.seeOther().isReady).toBe(true));
    await waitFor(() => expect(rival().isOnStreet).toBe(true));
    expect(unpackMove(rival().move).x).toBeCloseTo(before.x);
    // All of the match comes again.
    await waitFor(() =>
      expect(phone.onMatch.mock.calls[0][0]).toMatchObject({
        players: [{ money: 0 }, { money: 0 }],
        timeLeft: expect.any(Number)
      })
    );
    expect(friend.getEvents()).not.toContain('left');
    expect(phone.onClosed).not.toHaveBeenCalled();
    phone.room.leave();
    await waitFor(() => expect(friend.getEvents()).toContain('left'));
    await leaveAll(friend);
  });

  it('is given up when it is dead, although nobody closed it', async () => {
    const { phone, friend } = await startDriving();
    line.abandon();
    await waitFor(() => expect(phone.see().line).toBe('slow'));
    await waitFor(() => expect(phone.see().line).toBe('lost'));
    // The server still thought that the old line was fine.
    await waitFor(() => expect(phone.see().line).toBe('good'));
    expect(phone.onClosed).not.toHaveBeenCalled();
    expect(friend.see().players).toHaveLength(2);
    await leaveAll(phone, friend);
    // Or the next test would use one of the dead connections again.
    line.cut();
  });

  it('may break again and again while somebody comes back', async () => {
    const { phone, friend } = await startDriving();
    line.delay = 30;
    for (let i = 0; i < 25; i++) {
      line.cut();
      await pause(90 + 17 * i);
    }
    line.delay = 0;
    await waitFor(() => expect(phone.see().line).toBe('good'));
    await waitFor(() => expect(friend.seeOther().isConnected).toBe(true));
    expect(phone.onClosed).not.toHaveBeenCalled();
    expect(friend.getEvents()).not.toContain('left');
    await leaveAll(phone, friend);
  });

  it('does not cost the seat when the page is reloaded', async () => {
    const { phone, friend } = await startDriving();
    const seat = phone.room.getSeat();
    line.isStuck = true;
    const returning = enter((options) => returnToRoom(seat, options), false);
    await pause(700);
    line.cut();
    line.isStuck = false;
    const again = await returning;
    await waitFor(() => expect(again.see().phase).toBe(PHASES.driving));
    expect(again.see().myId).toBe(phone.see().myId);
    await leaveAll(phone, again, friend);
  });

  it('closes a room that nobody comes back to', async () => {
    const { phone, friend, code } = await startDriving();
    friend.room.leave();
    line.isStuck = true;
    line.cut();
    await waitFor(async () =>
      expect(await matchMaker.query({ roomId: code })).toHaveLength(0)
    );
    line.isStuck = false;
    await waitFor(() => expect(phone.onClosed).toHaveBeenCalledOnce());
  });
});
