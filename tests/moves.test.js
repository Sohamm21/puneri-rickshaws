import { describe, expect, it } from 'vitest';
import { BIKE, MOVES, RICKSHAW, ROOM, STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { createTravelCheck, isOnStreet } from '../shared/moveRules.js';
import {
  packMove,
  packPlace,
  readMove,
  unpackMove,
  unpackPlayer
} from '../shared/moves.js';
import { areTouching } from '../shared/street/footprint.js';
import { SCOOTER_FOOTPRINT } from '../shared/street/scooterParking.js';
import { findStartSlots } from '../shared/street/startSlots.js';

const map = loadMap();
const FOOTPRINT = { halfWidth: RICKSHAW.halfWidth, halfLength: RICKSHAW.halfLength };
const STATE = { x: -12.345, z: -80.5, yaw: 0.25, speed: 9.5, steer: -0.4, tilt: 0.1 };

describe('move messages', () => {
  it('arrive as they were sent', () => {
    const state = unpackMove(readMove(packMove(STATE, 3.21)));
    expect(state.time).toBe(3.21);
    for (const [name, value] of Object.entries(STATE)) {
      expect(state[name]).toBeCloseTo(value, 1);
    }
  });

  it('are refused when they make no sense', () => {
    const good = packMove(STATE, 1);
    const spoil = (i, value) => good.with(i, value);
    for (const bad of [
      ...[null, undefined, 5, 'move', {}, [], good.slice(1), [...good, 1]],
      ...[NaN, Infinity, '1', null, 0.5, 1e9].map((value) => spoil(1, value)),
      ...[-1, 2 ** 32].map((time) => spoil(0, time))
    ]) {
      expect(readMove(bad)).toBeNull();
    }
    expect(unpackMove(readMove(spoil(4, 1e6))).speed).toBeLessThan(22);
  });

  it('may be faster for a bike, which is also smaller', () => {
    const fast = packMove({ ...STATE, speed: 50 }, 1);
    const speedOf = (vehicle) => unpackMove(readMove(fast, vehicle)).speed;
    expect(speedOf('bike')).toBeGreaterThan(BIKE.maxSpeed);
    expect(speedOf('auto')).toBeLessThan(speedOf('bike'));
    const sizeOf = (vehicle) => unpackPlayer({ ...readMove(fast), vehicle }).halfWidth;
    expect(sizeOf('bike')).toBe(BIKE.halfWidth);
    expect(sizeOf('auto')).toBe(RICKSHAW.halfWidth);
  });
});

describe('start slots', () => {
  const slots = findStartSlots(map, ROOM.maxPlayers);

  it('begin where a player alone begins', () => {
    expect(slots[0]).toEqual(map.road.at(map.road.spawn));
  });

  it('keep everybody apart, on the road and off parked scooters', () => {
    expect(slots).toHaveLength(ROOM.maxPlayers);
    slots.forEach((slot, i) => {
      for (const other of slots.slice(i + 1)) {
        expect(areTouching(slot, other, FOOTPRINT)).toBe(false);
      }
      for (const scooter of map.layout.parkedScooters) {
        const parked = { ...scooter, ...SCOOTER_FOOTPRINT };
        expect(areTouching({ ...slot, ...FOOTPRINT }, parked)).toBe(false);
      }
      const { offset } = map.road.nearest(slot.x, slot.z);
      expect(Math.abs(offset) + RICKSHAW.halfWidth).toBeLessThan(STREET.drivingHalfWidth);
    });
  });
});

describe('checking moves', () => {
  const at = (distance, offset) => packPlace(map.road.at(distance, offset));

  it('knows the road and its lanes from the rest of the city', () => {
    const place = map.road.at(300);
    expect(isOnStreet(map, place.x, place.z)).toBe(true);
    const [lane] = map.lanes;
    const inLane = lane.path.at(lane.path.length / 2);
    expect(isOnStreet(map, inLane.x, inLane.z)).toBe(true);
    expect(isOnStreet(map, 900, 900)).toBe(false);
  });

  it('lets somebody drive at top speed, but not faster', () => {
    const drive = (speed, vehicle) => {
      const { accept } = createTravelCheck(map, 0, vehicle);
      let from = at(100);
      for (let time = 0.05; time < 20; time += 0.05) {
        const to = at(100 + speed * time);
        if (!accept(from, to, time)) return false;
        from = to;
      }
      return true;
    };
    expect(drive(RICKSHAW.maxSpeed)).toBe(true);
    expect(drive(RICKSHAW.maxSpeed * 1.8)).toBe(false);
    expect(drive(BIKE.maxSpeed, 'bike')).toBe(true);
    expect(drive(BIKE.maxSpeed * MOVES.speedSlack, 'auto')).toBe(false);
  });

  it('takes moves that a bad line held up, all at once', () => {
    const { accept } = createTravelCheck(map, 0);
    let from = at(100);
    for (let i = 1; i <= 4 * MOVES.perSecond; i++) {
      const to = at(100 + (i / MOVES.perSecond) * RICKSHAW.maxSpeed);
      expect(accept(from, to, 4)).toBe(true);
      from = to;
    }
  });

  it('takes the way driven without a connection, but no jump after waiting', () => {
    const away = createTravelCheck(map, 0);
    expect(away.accept(at(100), at(100 + 15 * RICKSHAW.maxSpeed), 15)).toBe(true);

    const waiting = createTravelCheck(map, 0);
    for (let time = 1; time < 60; time++) waiting.accept(at(100), at(100), time);
    expect(waiting.accept(at(100), at(300), 60)).toBe(false);
  });

  it('refuses a place off the street', () => {
    const { accept } = createTravelCheck(map, 0);
    expect(accept(at(300, 8), at(300, 30), 5)).toBe(false);
  });
});
