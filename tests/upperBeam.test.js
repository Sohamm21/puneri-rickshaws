import { describe, expect, it, vi } from 'vitest';
import { describeEvent } from '../client/ui/matchLines.js';
import { createDriver } from '../server/driver.js';
import { letBeamsBlind, letFlash } from '../server/upperBeam.js';
import { BIKE, UPPER_BEAM } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { createMatch } from '../shared/match/match.js';
import { packPlace } from '../shared/moves.js';
import { createClearDistance } from '../shared/street/outlines.js';
import { createBeamLamp, getBeamSide } from '../shared/upperBeam.js';

const { pause, bulb, slack, safeTime, time, reach } = UPPER_BEAM;
const nothingBetween = () => Infinity;
// With a yaw of 0 a vehicle looks towards negative z.
const SOURCE = { x: 0, z: 0, yaw: 0, halfLength: 1.3 };
const map = loadMap();

describe('whom an upper beam reaches', () => {
  const see = (rival, getClearDistance = nothingBetween) =>
    getBeamSide(SOURCE, rival, getClearDistance);

  it('dazzles from the front, and weaker through the mirrors', () => {
    expect(see({ x: 0, z: -15, yaw: Math.PI })).toBe('front');
    expect(see({ x: 1, z: -15, yaw: -Math.PI + 0.5 })).toBe('front');
    expect(see({ x: 0, z: -15, yaw: 0 })).toBe('mirrors');
    expect(see({ x: 0, z: -15, yaw: 2 * Math.PI })).toBe('mirrors');
  });

  it('does nothing to somebody side-on', () => {
    for (const yaw of [Math.PI / 2, -Math.PI / 2])
      expect(see({ x: 0, z: -15, yaw })).toBeNull();
  });

  it('ends after its reach, beside the cone and behind the vehicle', () => {
    expect(see({ x: 0, z: -(reach + 1), yaw: Math.PI })).toBe('front');
    expect(see({ x: 0, z: -(reach + 2), yaw: Math.PI })).toBeNull();
    expect(see({ x: 6, z: -15, yaw: Math.PI })).toBeNull();
    expect(see({ x: 1.5, z: 0, yaw: Math.PI })).toBeNull();
    expect(see({ x: 0, z: 10, yaw: 0 })).toBeNull();
  });

  it('does not go through a building', () => {
    const outline = [
      [-3, -8],
      [3, -8],
      [3, -6],
      [-3, -6]
    ];
    const getClearDistance = createClearDistance([{ outline }]);
    expect(see({ x: 0, z: -15, yaw: Math.PI }, getClearDistance)).toBeNull();
    expect(see({ x: 0, z: -5, yaw: Math.PI }, getClearDistance)).toBe('front');
  });
});

describe('the lamp', () => {
  it('needs a pause after each flash', () => {
    const lamp = createBeamLamp();
    expect(lamp.flash(5)).toEqual({ wait: pause, isBlown: false });
    expect(lamp.flash(5 + pause - 0.1)).toBeNull();
    expect(lamp.isReady(5 + pause)).toBe(true);
  });

  it('blows its bulb at the third flash in a short time, and begins anew after that', () => {
    const lamp = createBeamLamp();
    lamp.flash(0);
    lamp.flash(pause);
    expect(lamp.flash(bulb.window - 1)).toEqual({ wait: bulb.wait, isBlown: true });
    const ready = bulb.window - 1 + bulb.wait;
    expect(lamp.flash(ready - 0.1)).toBeNull();
    expect(lamp.flash(ready).isBlown).toBe(false);
    expect(lamp.flash(ready + pause).isBlown).toBe(false);
  });

  it('lasts for ever for somebody who does not flash too often', () => {
    const lamp = createBeamLamp();
    for (let i = 0; i < 10; i++)
      expect(lamp.flash((i * bulb.window) / 2)).toEqual({ wait: pause, isBlown: false });
  });

  it('is never stricter on the server than on the page', () => {
    const [page, server] = [createBeamLamp(), createBeamLamp({ slack })];
    // The messages arrive a little sooner or later than they were sent.
    const times = [0, pause, bulb.window, bulb.window + pause, 2 * bulb.window];
    times.forEach((at, i) => {
      expect(page.flash(at)).toMatchObject({ isBlown: false });
      expect(server.flash(at + (i % 2 ? -1 : 1) * 0.2)).toMatchObject({ isBlown: false });
    });
  });
});

describe('the upper beam in a room', () => {
  // Two drivers 15 m apart who look at each other.
  function setUp(vehicles = ['auto', 'auto'], hasTeams = false) {
    const places = { a: { x: 0, z: 0, yaw: 0 }, b: { x: 0, z: -15, yaw: Math.PI } };
    const players = new Map();
    const drivers = new Map();
    Object.entries(places).forEach(([id, place], i) => {
      const vehicle = vehicles[i];
      const there = { isConnected: true, isOnStreet: true, flashes: 0 };
      players.set(id, { ...packPlace(place), vehicle, ...there });
      drivers.set(id, createDriver(map, vehicle, 0));
    });
    const match = { blind: vi.fn() };
    const room = { players, drivers, match, hasTeams, getClearDistance: nothingBetween };
    return {
      players,
      drivers,
      blind: match.blind,
      flash: (id, now) =>
        letFlash({ driver: drivers.get(id), player: players.get(id) }, now),
      step: (now) => letBeamsBlind(room, now)
    };
  }

  it('blinds once for each flash, for as long as the lamp is on', () => {
    const { players, blind, flash, step } = setUp();
    step(0);
    expect(blind).not.toHaveBeenCalled();
    flash('a', 1);
    for (let now = 1; now < 3; now += 0.05) step(now);
    expect(blind).toHaveBeenCalledExactlyOnceWith([{ id: 'b', side: 'front' }], 'a');
    expect(players.get('a').flashes).toBe(1);
  });

  it('reaches somebody who comes into the light, but not after it is out', () => {
    for (const [late, count] of [
      [time - 0.1, 1],
      [time + 0.1, 0]
    ]) {
      const { players, blind, flash, step } = setUp();
      players.get('b').isOnStreet = false;
      flash('a', 1);
      step(1);
      players.get('b').isOnStreet = true;
      step(1 + late);
      expect(blind).toHaveBeenCalledTimes(count);
    }
  });

  it('checks the pause', () => {
    const { players, flash } = setUp();
    flash('a', 1);
    flash('a', 1 + pause - slack - 0.1);
    expect(players.get('a').flashes).toBe(1);
    flash('a', 1 + pause);
    expect(players.get('a').flashes).toBe(2);
  });

  it('leaves somebody alone for a while after that, whoever flashes', () => {
    const { players, drivers, blind, flash, step } = setUp();
    players.set('c', { ...players.get('a') });
    drivers.set('c', createDriver(map, 'auto', 0));
    players.get('a').z = -3000;
    players.get('a').isOnStreet = false;
    flash('c', 1);
    step(1);
    players.get('c').isOnStreet = false;
    players.get('a').isOnStreet = true;
    players.get('a').z = 0;
    // The flash begins while they are still safe and lasts until they no longer are.
    const start = safeTime + 1 - UPPER_BEAM.time / 2;
    flash('a', start);
    step(start);
    expect(blind).toHaveBeenCalledOnce();
    step(safeTime + 1);
    expect(blind).toHaveBeenCalledTimes(2);
  });

  it('spares the own team, who is offline and who lies on the road', () => {
    const own = setUp(['bike', 'bike'], true);
    own.flash('a', 1);
    own.step(1);
    expect(own.blind).not.toHaveBeenCalled();

    const other = setUp(['auto', 'bike'], true);
    other.flash('a', 1);
    other.players.get('b').isConnected = false;
    other.step(1);
    other.players.get('b').isConnected = true;
    other.drivers.get('b').fellAt = 1 - BIKE.fall.downTime / 2;
    other.step(1);
    expect(other.blind).not.toHaveBeenCalled();
    other.drivers.get('b').fellAt = -Infinity;
    other.step(1);
    expect(other.blind).toHaveBeenCalledOnce();
  });
});

describe('the news of it', () => {
  const players = ['Raju', 'Asha', 'Om'].map((name, i) => ({ id: 'abc'[i], name }));

  it('tells everybody in the light and whoever flashed, and costs nothing', () => {
    const match = createMatch(map, { seed: 1, players });
    match.takeEvents();
    match.blind(
      [
        { id: 'b', side: 'front' },
        { id: 'c', side: 'mirrors' },
        { id: 'gone', side: 'front' }
      ],
      'a'
    );
    const events = match.takeEvents();
    expect(events).toEqual([
      { to: 'b', type: 'blinded', name: 'Raju', side: 'front', mood: null },
      { to: 'c', type: 'blinded', name: 'Raju', side: 'mirrors', mood: null },
      { to: 'a', type: 'blindHit', names: ['Asha', 'Om'] }
    ]);
    expect(describeEvent(events[0])).toContain('Raju');
    expect(describeEvent(events[1])).toContain('mirrors');
    expect(describeEvent(events[2])).toContain('Asha and Om');
    expect(describeEvent({ type: 'bulbBlown' })).toMatch(/bulb/i);
  });
});
