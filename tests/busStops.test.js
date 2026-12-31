import { beforeAll, describe, expect, it } from 'vitest';
import { BUS_STOP, PHYSICS, STREET, TRAFFIC } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { getPushOut } from '../shared/street/footprint.js';
import { isInOpening } from '../shared/street/kerbs.js';
import { getGround } from '../shared/traffic/roadView.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const map = loadMap();
const { road, trips, speedBreakers, places, layout } = map;
const { busStops } = places;
const { halfLength } = TRAFFIC.kinds.bus;
// Where the middle of a bus is while its front door is at the shelter.
const standingPlaces = busStops.map(({ distance }) => distance - BUS_STOP.door);
// Somebody beside the road, so that the traffic there is awake.
const watchers = [250, 500].map((distance) => ({ ...road.at(distance, 12), speed: 0 }));

const isBus = ({ kind, isAway }) => kind === 'bus' && !isAway;
const placeOf = ({ place }) => road.nearest(place.x, place.z);

// How far the corners of a vehicle get from the middle of the road.
function getOutermost(vehicle) {
  const { x, z, yaw, halfWidth, halfLength: reach } = getGround(vehicle);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const corners = [
    [reach, halfWidth],
    [reach, -halfWidth],
    [-reach, halfWidth],
    [-reach, -halfWidth]
  ].map(([forward, right]) => {
    const { offset } = road.nearest(
      x - sin * forward + cos * right,
      z - cos * forward - sin * right
    );
    return Math.abs(offset);
  });
  return Math.max(...corners);
}

// Runs the traffic until `isDone` returns something, and returns that, or null after `seconds`.
function runUntil(traffic, seconds, isDone, rickshaws = watchers) {
  for (let step = 0; step < seconds / PHYSICS.timestep; step++) {
    traffic.update(PHYSICS.timestep, { rickshaws });
    const result = isDone(step * PHYSICS.timestep, step);
    if (result) return result;
  }
  return null;
}

// Traffic in which a bus has just begun the given `phase` of its halt, as { traffic, bus }.
function runToHalt(phase) {
  const traffic = createTraffic(road, { trips, speedBreakers });
  const bus = runUntil(traffic, 200, () =>
    traffic.vehicles.find((vehicle) => isBus(vehicle) && vehicle.halt?.phase === phase)
  );
  return { traffic, bus };
}

// A player on the road `ahead` metres before the middle of a bus.
function placePlayer(bus, ahead, speed = 0) {
  const { x, z, yaw } = bus.path.at(bus.distance + ahead, bus.offset);
  return { x, z, yaw, speed };
}

describe('the kerb at a bus stop', () => {
  it('is free of parked vehicles and waiting passengers', () => {
    const things = [
      ...layout.parkedCars,
      ...layout.parkedScooters,
      ...findKerbSpots(map)
    ].filter(({ x, z }) => Math.abs(road.nearest(x, z).offset) < STREET.boundaryOffset);
    for (const { side, distance } of busStops) {
      const { before, after } = BUS_STOP.kerb;
      const inTheWay = things.filter(
        (thing) =>
          thing.side === side &&
          thing.distance > distance - before &&
          thing.distance < distance + after
      );
      expect(inTheWay).toEqual([]);
    }
  });

  it('is on the side of the doors, away from junctions, signals and breakers', () => {
    const onRoad = speedBreakers.filter(({ lane }) => lane === null);
    const others = [
      ...road.signals,
      ...map.crossings,
      ...onRoad.map(({ distance }) => distance)
    ];
    busStops.forEach(({ side }, i) => {
      const middle = standingPlaces[i];
      expect(side).toBe('west');
      expect(isInOpening(map.kerbs.openings, side, middle, halfLength + 5)).toBe(false);
      for (const other of others)
        expect(Math.abs(other - middle)).toBeGreaterThan(halfLength + 5);
    });
  });
});

describe.each([false, true])('five minutes with buses, isEvening: %s', (isEvening) => {
  const halts = [];
  const seen = { outermost: 0, stuck: 0, overlaps: 0, passed: new Set() };

  // Notes how a bus halts and leaves.
  function watchHalt(bus, current, time) {
    const known = current.get(bus);
    if (!known && bus.halt?.phase === 'standing') {
      const halt = { from: time, ...placeOf(bus) };
      current.set(bus, halt);
      halts.push(halt);
    }
    if (known && bus.halt?.phase === 'leaving') known.stood ??= time - known.from;
    if (known && !bus.halt) {
      known.left = time - known.from;
      current.delete(bus);
    }
  }

  // Notes who touches a bus, and who gets past while it stands.
  function watchOthers(bus, near, behind) {
    const { distance } = placeOf(bus);
    for (const other of near) {
      const touch = getPushOut(getGround(bus), getGround(other));
      if (touch?.depth > 0.15 && !other.barging && !bus.barging) seen.overlaps++;
      if (!bus.halt?.isStanding) continue;
      if (placeOf(other).distance < distance) behind.add(other);
      else if (behind.delete(other)) seen.passed.add(other);
    }
  }

  beforeAll(() => {
    const traffic = createTraffic(road, { trips, speedBreakers, isEvening });
    const current = new Map();
    const behind = new Set();
    runUntil(traffic, 300, (time, step) => {
      const present = traffic.vehicles.filter(({ isAway }) => !isAway);
      for (const { stuckFor } of present) seen.stuck = Math.max(seen.stuck, stuckFor);
      for (const bus of present.filter(isBus)) {
        watchHalt(bus, current, time);
        if (step % 10 !== 0) continue;
        const { distance } = placeOf(bus);
        if (distance < 220 || distance > 700) continue;
        seen.outermost = Math.max(seen.outermost, getOutermost(bus));
        const near = present.filter(
          ({ place }) =>
            place !== bus.place &&
            Math.hypot(place.x - bus.place.x, place.z - bus.place.z) < 12
        );
        watchOthers(bus, near, behind);
      }
      return null;
    });
  }, 120_000);

  it('halts at each stop with the front door at the shelter, and leaves again', () => {
    for (const place of standingPlaces) {
      const here = halts.filter(({ distance }) => Math.abs(distance - place) < 0.5);
      expect(here.length).toBeGreaterThan(0);
      // No further than 0.7 m from the kerb.
      for (const { offset } of here) expect(offset).toBeLessThan(-4.5);
    }
    const left = halts.filter((halt) => halt.left);
    expect(left.length).toBeGreaterThan(2);
    for (const halt of left) {
      expect(halt.stood).toBeGreaterThan(BUS_STOP.halt - 0.1);
      expect(halt.stood).toBeLessThan(BUS_STOP.halt + BUS_STOP.patience + 0.2);
      expect(halt.left).toBeLessThan(45);
    }
  });

  it('never gets over the kerb', () => {
    expect(seen.outermost).toBeLessThan(STREET.roadHalfWidth);
  });

  it('lets others past, without a lasting jam or driving through each other', () => {
    expect(seen.passed.size).toBeGreaterThan(3);
    expect(seen.stuck).toBeLessThan(20);
    expect(seen.overlaps).toBeLessThan(3);
  });
});

describe('a bus at a stop with a player', () => {
  it('drives past a stop that is taken', () => {
    const { traffic, bus } = runToHalt('approach');
    const { stop } = bus.halt;
    const { x, z, yaw } = bus.path.at(stop.distance, stop.offset);
    let hasHalted = false;
    const isPast = () => {
      hasHalted ||= bus.halt?.phase === 'standing';
      return bus.distance > stop.distance + 12;
    };
    const rickshaws = [...watchers, { x, z, yaw, speed: 0 }];
    expect(runUntil(traffic, 60, isPast, rickshaws)).toBe(true);
    expect(hasHalted).toBe(false);
  });

  it('stays for its time when somebody honks and pushes, and then leaves', () => {
    const { traffic, bus } = runToHalt('standing');
    const pusher = placePlayer(bus, -6.2, 6);
    const { distance } = bus;
    const hasMoved = () => {
      traffic.honk(pusher);
      return bus.distance !== distance;
    };
    const rickshaws = [...watchers, pusher];
    expect(runUntil(traffic, BUS_STOP.halt - 0.5, hasMoved, rickshaws)).toBeNull();
    const isGone = () => bus.distance > distance + 5;
    expect(runUntil(traffic, 40, isGone, rickshaws)).toBe(true);
  });

  it('gets out behind a player who stands right in front of it', () => {
    const { traffic, bus } = runToHalt('standing');
    const rickshaws = [...watchers, placePlayer(bus, 9)];
    const { distance } = bus;
    const isGone = () => bus.distance > distance + 15;
    expect(runUntil(traffic, 90, isGone, rickshaws)).toBe(true);
  });
});
