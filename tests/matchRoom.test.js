import { ColyseusSDK } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { matchMaker } from '@colyseus/core';
import { joinRoom, openRoom, returnToRoom } from '../client/network/roomConnection.js';
import { describeError, describeReturnError } from '../client/network/roomErrors.js';
import { createGameServer } from '../server/createGameServer.js';
import {
  BACKFIRE,
  DUEL,
  GUTKA,
  MATCH,
  MOVES,
  PLAYER_CRASH,
  ROOM,
  TEAMS,
  PASSENGERS
} from '../shared/config.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { lerp } from '../shared/math.js';
import { packMove, unpackMove } from '../shared/moves.js';
import { countConnected, PHASES } from '../shared/room.js';
import { getCloudPlace } from '../shared/smokeClouds.js';
import { BACK_TEXT_LENGTH, cleanLook } from '../shared/looks.js';
import { DEFAULT_HORN } from '../shared/horns.js';
import { loadMap } from '../shared/maps/index.js';
import { packShove } from '../shared/lyingBike.js';
import { packPlayerCrash } from '../shared/playerCrash.js';
import { packCrash } from '../shared/traffic/crashMessage.js';
import { getTrafficBytes, readTraffic } from '../shared/traffic/snapshot.js';
import { createTraffic } from '../shared/traffic/traffic.js';

// Away from the usual port, so a running game does not get in the way.
const PORT = 2599;
const map = loadMap();
const { road, trips } = map;

// Waits until `check` no longer throws. A busy computer can need much longer than the usual second.
const waitFor = (check, options = { timeout: 15_000 }) => vi.waitFor(check, options);

describe('match room', () => {
  const server = createGameServer({ gracefullyShutdown: false });
  const client = new ColyseusSDK(`http://127.0.0.1:${PORT}`);

  beforeAll(() => server.listen(PORT));
  afterAll(() => server.gracefullyShutdown(false));

  // Says at once that the page has loaded the street.
  const getReady = (room) => {
    room.send('ready');
    return room;
  };
  const open = async (name = 'Raju') =>
    getReady(
      await client.create('match', {
        name,
        plate: 'bhau 7',
        horn: 'chicken',
        timeOfDay: 'blue'
      })
    );
  const join = async (room, name = 'Asha') =>
    getReady(await client.joinById(room.roomId, { name }));
  const getPlayers = (room) => [...room.state.players.values()];
  const getNames = (room) => getPlayers(room).map(({ name }) => name);
  // Cuts the connection, as a phone does in a tunnel or a page when it is reloaded.
  const drop = (room) => {
    room.reconnection.enabled = false;
    return room.leave(false);
  };

  it('lets a friend join with the code, and shows both everybody', async () => {
    const host = await open();
    expect(host.roomId).toMatch(/^[A-Z]{4}$/);
    const friend = await join(host);
    await waitFor(() => {
      expect(getNames(host)).toEqual(['Raju', 'Asha']);
      expect(getNames(friend)).toEqual(['Raju', 'Asha']);
    });
    expect(friend.state.timeOfDay).toBe('blue');
    expect(friend.state.hostId).toBe(host.sessionId);
    expect(friend.state.players.get(host.sessionId).horn).toBe('chicken');
    expect(friend.state.players.get(host.sessionId).plate).toBe('BHAU 7');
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
    await waitFor(() => expect(friend.state.phase).toBe(PHASES.driving));
    const error = await join(host).catch((reason) => reason);
    expect(describeError(error, 'ABCD')).toMatch(/already driving/);
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('waits for somebody who is still loading, and nobody drives off before', async () => {
    const host = await open();
    const friend = await client.joinById(host.roomId, { name: 'Asha' });
    await waitFor(() => expect(getNames(host)).toHaveLength(2));
    host.send('start');
    await waitFor(() => expect(host.state.phase).toBe(PHASES.loading));
    const before = { ...unpackMove(host.state.players.get(host.sessionId)) };
    host.send('move', packMove({ ...before, x: before.x + 0.5 }, 1));
    const late = await join(host).catch((reason) => reason);
    expect(describeError(late, 'ABCD')).toMatch(/already driving/);
    expect(unpackMove(host.state.players.get(host.sessionId))).toEqual(before);
    expect(host.state.phase).toBe(PHASES.loading);

    // Reloading the page while everybody waits starts the loading again.
    const { reconnectionToken } = host;
    await drop(host);
    await waitFor(() => expect(countConnected(getPlayers(friend))).toBe(1));
    getReady(friend);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(friend.state.phase).toBe(PHASES.loading);
    const back = getReady(await client.reconnect(reconnectionToken));
    await waitFor(() => expect(friend.state.phase).toBe(PHASES.driving));
    await Promise.all([back.leave(), friend.leave()]);
  });

  it('does not wait for ever, nor for somebody who leaves', async () => {
    const usualTime = ROOM.loadTime;
    const host = await open();
    const [friend, slow] = [
      await join(host),
      await client.joinById(host.roomId, { name: 'Mina' })
    ];
    await waitFor(() => expect(getNames(host)).toHaveLength(3));
    host.send('start');
    await waitFor(() => expect(host.state.phase).toBe(PHASES.loading));
    await slow.leave();
    await waitFor(() => expect(host.state.phase).toBe(PHASES.driving));
    await Promise.all([host.leave(), friend.leave()]);

    ROOM.loadTime = 0.3;
    try {
      const other = await open();
      const stuck = await client.joinById(other.roomId, { name: 'Mina' });
      await waitFor(() => expect(getNames(other)).toHaveLength(2));
      other.send('start');
      await waitFor(() => expect(stuck.state.phase).toBe(PHASES.driving));
      await Promise.all([other.leave(), stuck.leave()]);
    } finally {
      ROOM.loadTime = usualTime;
    }
  });

  it('hands the room over when the host leaves', async () => {
    const host = await open();
    const friend = await join(host);
    await host.leave();
    await waitFor(() => expect(friend.state.hostId).toBe(friend.sessionId));
    expect(getNames(friend)).toEqual(['Asha']);
    await friend.leave();
  });

  it('turns the seventh player away, and anyone with a wrong code', async () => {
    const host = await open();
    const friends = [];
    while (friends.length < ROOM.maxPlayers - 1) friends.push(await join(host));
    const full = await join(host).catch((reason) => reason);
    expect(describeError(full, 'ABCD')).toMatch(/full/);

    // Somebody who dropped out keeps their seat.
    await drop(friends[0]);
    await waitFor(() => expect(countConnected(getPlayers(host))).toBe(5));
    const stillFull = await join(host).catch((reason) => reason);
    expect(describeError(stillFull, 'ABCD')).toMatch(/full/);
    const wrong = await client.joinById('ZZZZ', {}).catch((reason) => reason);
    expect(describeError(wrong, 'ZZZZ')).toMatch(/no room ZZZZ/);
    await Promise.all([host, ...friends].map((room) => room.leave()));
  });

  it('never trusts what a page sends', async () => {
    const host = await client.create('match', {
      name: '  ',
      plate: ['<b>'],
      horn: { bad: true },
      look: { auto: '__proto__', bike: 7, text: ['<b>'], textStyle: {} }
    });
    await waitFor(() => expect(getNames(host)).toEqual(['Rickshawala']));
    expect(host.state.players.get(host.sessionId).horn).toBe(DEFAULT_HORN);
    expect(host.state.players.get(host.sessionId).plate).toMatch(/^[A-Z]{2} \d{4}$/);
    expect(host.state.players.get(host.sessionId).look.toJSON()).toEqual(cleanLook());
    await host.leave();
  });

  it('gives the last seat to only one of two', async () => {
    const host = await open();
    const friends = [];
    while (friends.length < ROOM.maxPlayers - 2) friends.push(await join(host));
    const race = await Promise.allSettled([join(host), join(host)]);
    const joined = race.filter(({ status }) => status === 'fulfilled');
    const refused = race.find(({ status }) => status === 'rejected');
    expect(joined).toHaveLength(1);
    expect(describeError(refused.reason, 'ABCD')).toMatch(/is full/);
    const everybody = [host, ...friends, joined[0].value];
    await Promise.all(everybody.map((room) => room.leave()));
  });

  it('opens many rooms at once with codes of their own, and frees them again', async () => {
    const rooms = await Promise.all(Array.from({ length: 12 }, () => open()));
    const codes = rooms.map(({ roomId }) => roomId);
    expect(new Set(codes).size).toBe(rooms.length);
    await Promise.all(rooms.map((room) => room.leave()));
    await waitFor(async () =>
      expect(await matchMaker.query({ roomId: codes[0] })).toHaveLength(0)
    );
  });

  it('numbers players with the same name', async () => {
    const host = await open('Raju');
    const friend = await join(host, 'Raju');
    await waitFor(() => expect(getNames(host)).toEqual(['Raju', 'Raju 2']));
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('hands over when the host drops, and gives the seat back after a reload', async () => {
    const host = await open();
    const friend = await join(host);
    const { reconnectionToken, sessionId } = host;
    await drop(host);
    await waitFor(() => expect(friend.state.hostId).toBe(friend.sessionId));
    expect(getNames(friend)).toEqual(['Raju', 'Asha']);

    // Nobody can start alone while the other one is away.
    friend.send('start');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(friend.state.phase).toBe(PHASES.lobby);

    const returned = getReady(await client.reconnect(reconnectionToken));
    expect(returned.sessionId).toBe(sessionId);
    await waitFor(() => expect(countConnected(getPlayers(friend))).toBe(2));
    expect(friend.state.hostId).toBe(friend.sessionId);

    friend.send('start');
    await waitFor(() => expect(returned.state.phase).toBe(PHASES.driving));
    const drivingToken = returned.reconnectionToken;
    await drop(returned);
    const back = await client.reconnect(drivingToken);
    await waitFor(() => expect(back.state?.phase).toBe(PHASES.driving));
    await Promise.all([back.leave(), friend.leave()]);
  });

  it('frees the seat when the time to come back is up', async () => {
    const usualTime = ROOM.reconnectTime;
    ROOM.reconnectTime = 0.2;
    try {
      const host = await open();
      const friend = await join(host);
      const { reconnectionToken } = friend;
      await waitFor(() => expect(getNames(host)).toEqual(['Raju', 'Asha']));
      await drop(friend);
      await waitFor(() => expect(getNames(host)).toEqual(['Raju']));
      const late = await client.reconnect(reconnectionToken).catch((reason) => reason);
      expect(describeReturnError(late, 'ABCD')).toMatch(/away too long/);
      await host.leave();
    } finally {
      ROOM.reconnectTime = usualTime;
    }
  });

  // Two friends on the road.
  async function startDriving() {
    const host = await open();
    const friend = await join(host);
    await waitFor(() => expect(getNames(host)).toHaveLength(2));
    host.send('start');
    await waitFor(() => expect(friend.state.phase).toBe(PHASES.driving));
    return { host, friend };
  }
  const getPlace = (room, { sessionId }) => unpackMove(room.state.players.get(sessionId));
  const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));

  it('gives everybody their own place, and shows the others where they drive', async () => {
    const { host, friend } = await startDriving();
    const start = getPlace(friend, host);
    const other = getPlace(friend, friend);
    expect(Math.hypot(start.x - other.x, start.z - other.z)).toBeGreaterThan(2);

    await pause(200);
    const moved = { ...start, x: start.x + 0.5, speed: 3 };
    host.send('move', packMove(moved, 1));
    host.send('horn');
    host.send('horn');
    await waitFor(() => expect(getPlace(friend, host).x).toBeCloseTo(moved.x));
    await pause(100);
    expect(friend.state.players.get(host.sessionId).horns).toBe(1);

    // Dropping out leaves the rickshaw standing there, and a reload gets the same place back.
    const { reconnectionToken } = host;
    await drop(host);
    await waitFor(() => expect(getPlace(friend, host).speed).toBe(0));
    const back = await client.reconnect(reconnectionToken);
    await waitFor(() => expect(getPlace(back, host).x).toBeCloseTo(moved.x));
    await back.leave();
    await waitFor(() => expect(getNames(friend)).toHaveLength(1));
    await friend.leave();
  });

  it('puts somebody back who cannot be where they say', async () => {
    const { host, friend } = await startDriving();
    const putBack = vi.fn();
    host.onMessage('putBack', putBack);
    const start = getPlace(friend, host);
    host.send('move', packMove({ ...start, z: start.z - 200 }, 1));
    host.send('move', packMove({ ...start, z: start.z - 201 }, 1.05));
    host.send('move', ['x', NaN, {}]);
    await waitFor(() => expect(putBack).toHaveBeenCalledOnce());
    await pause(100);
    expect(getPlace(friend, host).z).toBe(start.z);
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('sends everybody the same traffic, and tells them about a crash that can be true', async () => {
    const { host, friend } = await startDriving();
    const { vehicles } = createTraffic(road, { trips });
    const count = vehicles.length;
    const latest = new Map();
    const crashes = [];
    for (const room of [host, friend]) {
      room.onMessage('street', (bytes) =>
        latest.set(room, bytes.slice(0, getTrafficBytes(count)))
      );
      room.onMessage('crash', (numbers) => crashes.push(numbers));
      room.onMessage('knockdown', (numbers) => crashes.push(numbers));
    }
    await waitFor(() => {
      expect(latest.size).toBe(2);
      expect(latest.get(host)).toEqual(latest.get(friend));
    });
    expect(readTraffic(latest.get(host), vehicles).time).toBeGreaterThan(0);

    // Nothing starts near the players, so nobody can have hit anything yet.
    const impact = {
      hardness: 1,
      vehicle: { push: { x: 1, z: 0 }, velocity: { x: 0, z: -5 }, turn: 0 }
    };
    const start = getPlace(host, host);
    vehicles.forEach((_, i) => host.send('crash', packCrash(i, impact, start)));
    host.send('crash', { index: 'x' });
    // Nor does anybody believe that they knocked somebody over far away, or nobody at all.
    host.send('knockdown', [0, 90000, 0, 0, 50, 0, 0, 0, 1000]);
    host.send('knockdown', 'x');
    await pause(200);
    expect(crashes).toEqual([]);

    // Whoever comes back gets the traffic again.
    const { reconnectionToken } = friend;
    await drop(friend);
    const back = await client.reconnect(reconnectionToken);
    const onTraffic = vi.fn();
    back.onMessage('street', onTraffic);
    await waitFor(() => expect(onTraffic).toHaveBeenCalled());
    await Promise.all([host.leave(), back.leave()]);
  });

  // Puts together what a page hears of the match.
  function follow(room) {
    const heard = { view: {}, events: [], bytes: 0 };
    room.onMessage('match', (news) => {
      Object.assign(heard.view, news);
      heard.bytes += JSON.stringify(news).length;
    });
    room.onMessage('matchEvent', (event) => heard.events.push(event));
    room.send('sync');
    return heard;
  }

  it('blinds a rival with the upper beam, and lets nobody flash again at once', async () => {
    const { host, friend } = await startDriving();
    const [flasher, blinded] = [follow(host), follow(friend)];
    const rival = getPlace(friend, friend);
    const from = getPlace(friend, host);
    const behind = {
      ...rival,
      x: rival.x + 6 * Math.sin(rival.yaw),
      z: rival.z + 6 * Math.cos(rival.yaw)
    };
    for (let i = 1; i <= 10; i++) {
      const x = lerp(from.x, behind.x, i / 10);
      const z = lerp(from.z, behind.z, i / 10);
      host.send('move', packMove({ ...behind, x, z }, i / 10));
      await pause(100);
    }
    // Whom it hit is not for the page to say.
    host.send('flash', friend.sessionId);
    host.send('flash');
    await waitFor(() =>
      expect(blinded.events).toContainEqual({
        type: 'blinded',
        name: 'Raju',
        side: 'mirrors',
        mood: null
      })
    );
    await waitFor(() =>
      expect(flasher.events).toContainEqual({ type: 'blindHit', names: ['Asha'] })
    );
    await waitFor(() => expect(friend.state.players.get(host.sessionId).flashes).toBe(1));
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('runs a match with passengers, a result and a way back to the lobby', async () => {
    const usualLength = MATCH.length;
    const usualStretch = PASSENGERS.firstStretch;
    // With the time that the engines take to start, about nine seconds.
    MATCH.length = 4;
    // The first passenger waits so near that the server believes somebody who is there after a few seconds.
    PASSENGERS.firstStretch = 0;
    try {
      const { host, friend } = await startDriving();
      const [own, other] = [follow(host), follow(friend)];
      await waitFor(() => expect(own.view.passengers).toHaveLength(DUEL.waiting));
      expect(other.view.passengers).toEqual(own.view.passengers);

      // Far enough from the start that getting there takes a few seconds.
      const spots = findKerbSpots(map);
      const { x, z } = spots[own.view.passengers[0].spot];
      host.send('quote', 0);
      await pause(4500);
      host.send('move', packMove({ ...getPlace(host, host), x, z }, 5));
      await waitFor(() => expect(own.view.offer?.quotes).toHaveLength(4), 3000);
      // Nobody else knows about it, and money cannot be sent.
      expect(other.view.offer).toBeNull();
      host.send('quote', 1e9);
      host.send('pothole', 'x');
      host.send('quote', 0);
      await waitFor(() => expect(own.view.offer).toBeNull(), 3000);
      const hasTrip = own.view.trip !== null;

      // A page that was reloaded hears everything again.
      const { reconnectionToken } = host;
      await drop(host);
      const back = getReady(await client.reconnect(reconnectionToken));
      const again = follow(back);
      await waitFor(() => expect(again.view.players).toHaveLength(2));
      expect(again.view.trip !== null).toBe(hasTrip);

      await waitFor(() => expect(friend.state.phase).toBe(PHASES.results), 9000);
      expect(other.view).toMatchObject({ isOver: true, trip: null });
      expect(other.view.players.map(({ money }) => money)).toEqual([0, 0]);
      expect(other.view.awards).toHaveLength(2);
      // Nobody wins a match without any money.
      expect(getPlayers(friend).map(({ wins }) => wins)).toEqual([0, 0]);
      const late = follow(friend);
      await waitFor(() => expect(late.view.isOver).toBe(true));

      const { hostId } = friend.state;
      const [boss, guest] = hostId === friend.sessionId ? [friend, back] : [back, friend];
      guest.send('again');
      await pause(200);
      expect(friend.state.phase).toBe(PHASES.results);
      boss.send('again');
      await waitFor(() => expect(friend.state.phase).toBe(PHASES.lobby));
      expect(getNames(friend)).toHaveLength(2);
      const next = follow(guest);
      boss.send('start');
      await waitFor(() => expect(guest.state.phase).toBe(PHASES.driving));
      await waitFor(() => expect(next.view.isOver).toBe(false));
      await Promise.all([back.leave(), friend.leave()]);
    } finally {
      MATCH.length = usualLength;
      PASSENGERS.firstStretch = usualStretch;
    }
  });

  describe('with bikes against autos', () => {
    const usualTime = ROOM.teamsTime;
    beforeAll(() => (ROOM.teamsTime = 0.3));
    afterAll(() => (ROOM.teamsTime = usualTime));

    const isBike = (room, { sessionId }) =>
      room.state.players.get(sessionId).vehicle === 'bike';
    // Two friends on the road, the one on the bike first.
    async function startTeams() {
      const host = await open();
      const friend = await join(host);
      await waitFor(() => expect(getNames(host)).toHaveLength(2));
      host.send('mode', 'mafia');
      await waitFor(() => expect(friend.state.mode).toBe('mafia'));
      host.send('ready', 'mafia');
      friend.send('ready', 'mafia');
      host.send('start');
      await waitFor(() => expect(friend.state.phase).toBe(PHASES.loading));
      expect(isBike(friend, host)).not.toBe(isBike(friend, friend));
      await waitFor(() => expect(host.state.phase).toBe(PHASES.driving));
      return isBike(friend, host) ? [host, friend] : [friend, host];
    }

    it('lets only the host choose the mode, and waits until all pages have it', async () => {
      const host = await open();
      const friend = await join(host);
      await waitFor(() =>
        expect(getPlayers(host).every((one) => one.isReady)).toBe(true)
      );
      friend.send('mode', 'mafia');
      for (const bad of ['tanks', null, { id: 'mafia' }]) host.send('mode', bad);
      await pause(150);
      expect(host.state.mode).toBe('autos');
      host.send('mode', 'mafia');
      await waitFor(() => expect(friend.state.mode).toBe('mafia'));
      await waitFor(() =>
        expect(getPlayers(friend).map(({ isReady }) => isReady)).toEqual([false, false])
      );
      // What was loaded for the other mode is not enough.
      friend.send('ready', 'autos');
      host.send('ready', 'mafia');
      host.send('start');
      await pause(500);
      expect(host.state.phase).toBe(PHASES.loading);
      host.send('mode', 'autos');
      friend.send('ready', 'mafia');
      await waitFor(() => expect(host.state.phase).toBe(PHASES.driving));
      expect(host.state.mode).toBe('mafia');
      await Promise.all([host.leave(), friend.leave()]);
    });

    it('gives autos only in the usual mode, and lets nobody there bang', async () => {
      const { host, friend } = await startDriving();
      expect(getPlayers(friend).map(({ vehicle }) => vehicle)).toEqual(['auto', 'auto']);
      host.send('bang');
      host.send('fall', 1);
      await pause(200);
      expect(friend.state.players.get(host.sessionId)).toMatchObject({
        bangs: 0,
        falls: 0
      });
      await Promise.all([host.leave(), friend.leave()]);
    });

    it('tells the player of a lying bike that somebody drove into it', async () => {
      const [bike, auto] = await startTeams();
      const heard = [];
      bike.onMessage('shove', (shove) => heard.push(shove));
      const numbers = packShove({ push: { x: 0, z: -2 }, turn: 0 });
      // It still stands.
      auto.send('shove', { with: bike.sessionId, numbers });
      await pause(100);
      expect(heard).toEqual([]);
      bike.send('fall', 1);
      await pause(100);
      auto.send('shove', { with: bike.sessionId, numbers });
      await waitFor(() => expect(heard).toHaveLength(1));
      expect(heard[0]).toEqual({ from: auto.sessionId, numbers });
      await Promise.all([bike.leave(), auto.leave()]);
    });

    it('keeps the vehicle over a reload, and hands the choice to the next host', async () => {
      const [bike, auto] = await startTeams();
      const { reconnectionToken } = bike;
      await drop(bike);
      const back = await client.reconnect(reconnectionToken);
      await waitFor(() => expect(back.state?.phase).toBe(PHASES.driving));
      expect(isBike(back, back)).toBe(true);
      await Promise.all([back.leave(), auto.leave()]);

      const host = await open();
      const friend = await join(host);
      host.send('mode', 'mafia');
      await waitFor(() => expect(friend.state.mode).toBe('mafia'));
      await host.leave();
      await waitFor(() => expect(friend.state.hostId).toBe(friend.sessionId));
      expect(friend.state.mode).toBe('mafia');
      friend.send('mode', 'autos');
      await waitFor(() => expect(friend.state.mode).toBe('autos'));
      await friend.leave();
    });

    it('slows an auto down in the smoke of a bike, and tells both', async () => {
      const [bike, auto] = await startTeams();
      const [rider, driver] = [follow(bike), follow(auto)];
      await waitFor(() => expect(driver.view.teams.auto.target).toBe(500));
      const start = getPlace(bike, bike);
      const from = getPlace(auto, auto);
      bike.send('bang');
      await pause(400);
      expect(driver.events).toEqual([]);
      const cloud = getCloudPlace(start);
      for (let i = 1; i <= 10; i++) {
        const x = lerp(from.x, cloud.x, i / 10);
        const z = lerp(from.z, cloud.z, i / 10);
        auto.send('move', packMove({ ...from, x, z, speed: 5 }, i / 10));
        await pause(100);
      }
      await waitFor(() =>
        expect(driver.events).toContainEqual({ type: 'smoked', mood: null })
      );
      await waitFor(() =>
        expect(rider.events.map(({ type }) => type)).toEqual(['smokeHit'])
      );
      expect(bike.state.players.get(auto.sessionId).smokes).toBe(1);
      expect(bike.state.players.get(bike.sessionId).smokes).toBe(0);
      await Promise.all([bike.leave(), auto.leave()]);
    });

    it('lets gutka hit a biker once for each spit, and leaves him alone after that', async () => {
      const [bike, auto] = await startTeams();
      const [rider, driver] = [follow(bike), follow(auto)];
      await waitFor(() => expect(driver.view.spits).toBe(GUTKA.spits));
      const hits = () => rider.events.filter(({ type }) => type === 'spatOn');
      const place = getPlace(bike, bike);
      await pause(600);
      const near = { ...place, x: place.x - 1.8 };
      const from = getPlace(auto, auto);
      for (let i = 1; i <= 10; i++) {
        const x = lerp(from.x, near.x, i / 10);
        const z = lerp(from.z, near.z, i / 10);
        auto.send('move', packMove({ ...near, x, z }, i / 10));
        await pause(100);
      }
      // Without a spit there is no hit, and a bike cannot spit at all.
      auto.send('spitHit', bike.sessionId);
      bike.send('spit');
      auto.send('spit');
      auto.send('spitHit', auto.sessionId);
      auto.send('spitHit', bike.sessionId);
      auto.send('spitHit', bike.sessionId);
      await waitFor(() => expect(hits()).toEqual([{ type: 'spatOn', mood: null }]));
      await waitFor(() =>
        expect(driver.events.map(({ type }) => type)).toEqual(['spitHit'])
      );
      // The state of the room can come a moment after the news of the hit.
      await waitFor(() => expect(bike.state.players.get(auto.sessionId).spits).toBe(1));
      expect(auto.state.players.get(bike.sessionId).spits).toBe(0);
      await pause(GUTKA.pause * 1000 + 100);
      auto.send('spit');
      auto.send('spitHit', bike.sessionId);
      await waitFor(() => expect(driver.view.spits).toBe(GUTKA.spits - 2));
      await pause(200);
      expect(hits()).toHaveLength(1);
      await Promise.all([bike.leave(), auto.leave()]);
    });

    it('waits for a team that lost the connection, and ends when it is gone', async () => {
      const [bike, auto] = await startTeams();
      const { reconnectionToken } = bike;
      await drop(bike);
      await pause(300);
      expect(auto.state.phase).toBe(PHASES.driving);
      const back = getReady(await client.reconnect(reconnectionToken));
      const again = follow(back);
      await waitFor(() =>
        expect(again.view.teams.bike.target).toBe(TEAMS.perMember.bike)
      );
      await back.leave();
      await waitFor(() => expect(auto.state.phase).toBe(PHASES.results));
      const late = follow(auto);
      await waitFor(() =>
        expect(late.view.teams.result).toEqual({ winner: 'auto', reason: 'gone' })
      );
      // Another match with teams begins like the first one.
      auto.send('again');
      await waitFor(() => expect(auto.state.phase).toBe(PHASES.lobby));
      const friend = await join(auto);
      auto.send('ready', 'mafia');
      friend.send('ready', 'mafia');
      auto.send('start');
      await waitFor(() => expect(friend.state.phase).toBe(PHASES.driving));
      await Promise.all([auto.leave(), friend.leave()]);
    });

    it('lets the others know about bangs and falls, but not too many', async () => {
      const [bike, auto] = await startTeams();
      const seen = () => auto.state.players.get(bike.sessionId);
      for (let i = 0; i < 30; i++) bike.send('bang');
      for (const side of [0, 'x', null, 5]) bike.send('fall', side);
      await pause(150);
      expect(seen().falls).toBe(0);
      expect(seen().bangs).toBe(2 * BACKFIRE.bangs);
      bike.send('fall', -1);
      bike.send('fall', 1);
      auto.send('fall', 1);
      auto.send('bang');
      await waitFor(() => expect(seen()).toMatchObject({ falls: 1, fallSide: -1 }));
      await pause(100);
      expect(seen().falls).toBe(1);
      const other = auto.state.players.get(auto.sessionId);
      expect([other.falls, other.bangs]).toEqual([0, 0]);
      await Promise.all([bike.leave(), auto.leave()]);
    });
  });

  it('tells a player that somebody crashed into them, if that can be true', async () => {
    const host = await open();
    const friend = await join(host);
    const heard = [];
    friend.onMessage('playerCrash', (crash) => heard.push(crash));
    host.send('start');
    await waitFor(() => expect(friend.state.phase).toBe(PHASES.driving));
    const claim = (closing) => ({
      with: friend.sessionId,
      numbers: packPlayerCrash({ closing, away: { x: 1, z: 0 }, turn: 0 })
    });
    // Too slow to be a crash, nobody, oneself and nonsense.
    host.send('playerCrash', claim(1));
    host.send('playerCrash', { ...claim(9), with: 'nobody' });
    host.send('playerCrash', { ...claim(9), with: host.sessionId });
    host.send('playerCrash', null);

    // Both stand side by side at the start, so it is cut down to what the server allows for the line.
    host.send('playerCrash', claim(9));
    host.send('playerCrash', claim(9));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(heard).toHaveLength(1);
    expect(heard[0].from).toBe(host.sessionId);
    expect(heard[0].numbers[0]).toBe(PLAYER_CRASH.speedSlack * 1000);
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('plays a sound of the chat menu for the others, and says who it is from', async () => {
    const { host, friend } = await startDriving();
    const heard = { host: [], friend: [] };
    host.onMessage('chatSound', (played) => heard.host.push(played));
    friend.onMessage('chatSound', (played) => heard.friend.push(played));
    host.send('chatSound', 'nuclear');
    host.send('chatSound', { id: 'violin' });
    host.send('chatSound', 'violin');
    // Not so soon after the last one.
    host.send('chatSound', 'laugh');
    friend.send('chatSound', 'lekin');
    await waitFor(() => expect(heard.host).toHaveLength(1));
    await pause(100);
    expect(heard.friend).toEqual([{ from: host.sessionId, id: 'violin' }]);
    expect(heard.host).toEqual([{ from: friend.sessionId, id: 'lekin' }]);
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('does not cut off somebody who drives and honks all the time', async () => {
    const { host, friend } = await startDriving();
    const start = getPlace(friend, host);
    // Everything that a line held up for a few seconds.
    for (let i = 0; i < 5 * MOVES.perSecond; i++) host.send('move', packMove(start, i));
    for (let i = 0; i < 10; i++) host.send('horn');
    await pause(300);
    expect(countConnected(getPlayers(friend))).toBe(2);
    await Promise.all([host.leave(), friend.leave()]);
  });

  it('goes on when somebody sends nonsense or far too much', async () => {
    const host = await open();
    const [nonsense, flood] = [await join(host), await join(host)];
    await waitFor(() => expect(getNames(host)).toHaveLength(3));
    nonsense.send('money', { amount: 1e9 });
    for (let i = 0; i < 2 * ROOM.mostMessagesPerSecond; i++)
      flood.send('start', { deep: [i] });
    await waitFor(() => expect(countConnected(getPlayers(host))).toBe(1));
    expect(host.state.phase).toBe(PHASES.lobby);
    const friend = await join(host, 'Mina');
    await waitFor(() => expect(getNames(host)).toContain('Mina'));
    await Promise.all([host.leave(), friend.leave()]);
  });

  describe('from the page', () => {
    // What the page around the connection would do.
    const createOptions = (signal = new AbortController().signal) => ({
      signal,
      onSlow: vi.fn(),
      onChange: vi.fn(),
      onClosed: vi.fn()
    });
    const usualPort = ROOM.serverPort;

    beforeAll(() => {
      vi.stubGlobal('window', { location: { protocol: 'http:', hostname: '127.0.0.1' } });
      ROOM.serverPort = PORT;
    });
    afterAll(() => {
      ROOM.serverPort = usualPort;
      vi.unstubAllGlobals();
    });

    it('opens, joins and returns to a room', async () => {
      const host = await openRoom({ name: 'Raju' }, createOptions());
      const options = createOptions();
      const friend = await joinRoom(host.getSeat().code, { name: 'Asha' }, options);
      await waitFor(() => expect(options.onChange).toHaveBeenCalled());
      expect(options.onChange.mock.lastCall[0]).toMatchObject({ isReconnecting: false });

      // The same seat opened again, as after a quick reload, takes over from the old page.
      const again = createOptions();
      const returned = await returnToRoom(friend.getSeat(), again);
      await waitFor(() => expect(again.onChange).toHaveBeenCalled());
      expect(again.onChange.mock.lastCall[0].players).toHaveLength(2);
      host.leave();
      returned.leave();
    });

    it('shows everybody the same looks, cleaned, also after a reload and a second match', async () => {
      const usualLength = MATCH.length;
      MATCH.length = 1;
      const look = {
        auto: 'wedding',
        bike: 'royal',
        text: '  Horn\n नको ' + 'x'.repeat(40),
        textStyle: 'diagonal',
        bottomText: 'Keep distance'
      };
      const wanted = cleanLook(look);
      expect([...wanted.text]).toHaveLength(BACK_TEXT_LENGTH);
      const [hostView, friendView] = [createOptions(), createOptions()].map(
        (options) => ({ ...options, onRivals: vi.fn() })
      );
      const getLooks = ({ onChange }) =>
        onChange.mock.lastCall?.[0].players.map((player) => player.look);
      const getPhase = ({ onChange }) => onChange.mock.lastCall?.[0].phase;
      const getRival = ({ onRivals }) => onRivals.mock.lastCall?.[0][0];
      try {
        const host = await openRoom({ name: 'Raju', look }, hostView);
        const { code } = host.getSeat();
        // A page from before there were looks sends none.
        const friend = await joinRoom(code, { name: 'Asha' }, friendView);
        const everybody = [wanted, cleanLook()];
        await waitFor(() => {
          expect(getLooks(hostView)).toEqual(everybody);
          expect(getLooks(friendView)).toEqual(everybody);
        });

        host.setReady('money');
        friend.setReady('money');
        host.start();
        await waitFor(() => expect(getRival(friendView)?.look).toEqual(wanted));
        // News of where they drive brings the same object, so that nothing is painted again.
        const { look: seen, move } = getRival(friendView);
        const { x, z, yaw } = unpackMove(move);
        host.move({ x: x + 0.1, z, yaw, speed: 0, steer: 0, tilt: 0 }, 1);
        await waitFor(() => expect(getRival(friendView).move.x).not.toBe(move.x));
        expect(getRival(friendView).look).toBe(seen);
        // The same seat again, as after a reload. The friend is the host from then on.
        const againView = { ...createOptions(), onRivals: vi.fn() };
        const again = await returnToRoom(host.getSeat(), againView);
        await waitFor(() => expect(getLooks(againView)).toEqual(everybody));
        again.setReady('money');
        await waitFor(() => expect(getPhase(friendView)).toBe(PHASES.results));

        for (const seat of [again, friend]) seat.playAgain();
        await waitFor(() => expect(getPhase(friendView)).toBe(PHASES.lobby));
        friendView.onRivals.mockClear();
        for (const seat of [again, friend]) seat.start();
        await waitFor(() => expect(getRival(friendView)?.look).toEqual(wanted));
        expect(getLooks(againView)).toEqual(everybody);
        again.leave();
        friend.leave();
      } finally {
        MATCH.length = usualLength;
      }
    });

    it('leaves nobody in a room after the player stopped waiting', async () => {
      const before = (await matchMaker.query({})).map(({ roomId }) => roomId);
      const stopper = new AbortController();
      const opening = openRoom({ name: 'Raju' }, createOptions(stopper.signal));
      // Any later and a quick server could have let the player in already.
      setImmediate(() => stopper.abort());
      await expect(opening).rejects.toBeTruthy();
      await waitFor(
        async () => {
          const rooms = (await matchMaker.query({})).map(({ roomId }) => roomId);
          expect(rooms.filter((code) => !before.includes(code))).toEqual([]);
        },
        { timeout: 3000 }
      );
    });

    it('says that a sleeping server takes longer, and gives up in the end', async () => {
      const usual = { ...ROOM };
      Object.assign(ROOM, { serverPort: 1, wakeTime: 0.4, wakePause: 0.1 });
      ROOM.wakeNoticeTime = 0.1;
      try {
        const options = createOptions();
        const error = await openRoom({ name: 'Raju' }, options).catch((reason) => reason);
        expect(options.onSlow).toHaveBeenCalledOnce();
        expect(describeError(error)).toMatch(/not answering/);
      } finally {
        Object.assign(ROOM, usual);
      }
    });
  });
});
