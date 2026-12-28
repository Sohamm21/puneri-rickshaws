import { describe, expect, it } from 'vitest';
import { PHYSICS, RICKSHAW } from '../shared/config.js';
import { loadWholeRoad } from './wholeRoad.js';
import { getPushOut } from '../shared/street/footprint.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const dt = PHYSICS.timestep;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('drivers who hear a horn', () => {
  const { road } = loadWholeRoad();

  // Follows one vehicle closely for a few seconds. Returns whether it cleared the way.
  function follow(kind, seed, { isHonking, isFacingAway = false }) {
    const traffic = createTraffic(road, { seed });
    const vehicle = traffic.vehicles.find((one) => one.kind === kind && !one.isWrongWay);
    traffic.vehicles.splice(0, traffic.vehicles.length, vehicle);
    Object.assign(vehicle, { isAway: false, distance: 300, offset: 0, wantedOffset: 0 });
    for (let time = 0; time < 5; time += dt) {
      const place = road.at(vehicle.distance - vehicle.halfLength - 4);
      const yaw = place.yaw + (isFacingAway ? Math.PI : 0);
      const rickshaw = { ...place, yaw, speed: vehicle.speed };
      if (isHonking && time === 0) traffic.honk(rickshaw);
      traffic.update(dt, { rickshaws: [rickshaw] });
    }
    return Math.abs(vehicle.offset) > vehicle.halfWidth + RICKSHAW.halfWidth;
  }

  const countCleared = (kind, options) =>
    SEEDS.filter((seed) => follow(kind, seed, options)).length;

  it.each(['scooter', 'car', 'tempo', 'bus'])('mostly let it past: %s', (kind) => {
    expect(countCleared(kind, { isHonking: false })).toBe(0);
    const cleared = countCleared(kind, { isHonking: true });
    expect(cleared).toBeGreaterThan(SEEDS.length / 2);
  });

  it.each([
    ['north', 1],
    ['south', -1]
  ])('indicate the side they move to, then stop, heading %s', (_, direction) => {
    let moves = 0;
    for (const seed of SEEDS) {
      const traffic = createTraffic(road, { seed });
      const vehicle = traffic.vehicles.find(
        ({ kind, isWrongWay }) => kind === 'scooter' && isWrongWay === direction < 0
      );
      traffic.vehicles.splice(0, traffic.vehicles.length, vehicle);
      const place = { distance: 300, offset: 0, wantedOffset: 0, homeOffset: 0 };
      Object.assign(vehicle, { isAway: false, ...place });
      const { yaw, ...behind } = road.at(300 - 10 * direction);
      const facing = yaw + (direction > 0 ? 0 : Math.PI);
      traffic.honk({ ...behind, yaw: facing, speed: 5 });
      const signals = new Set();
      for (let time = 0; time < 6; time += dt) {
        traffic.update(dt);
        if (vehicle.horn?.signal) signals.add(vehicle.horn.signal);
      }
      expect(vehicle.horn?.signal ?? 0).toBe(0);
      if (signals.size === 0) continue;
      moves++;
      expect(signals.size).toBe(1);
      // Their right is towards the east only when they head north.
      if (direction > 0) expect([...signals][0]).toBe(Math.sign(vehicle.offset));
    }
    expect(moves).toBeGreaterThan(SEEDS.length / 2);
  });

  it('do not mind one that points the other way', () => {
    expect(countCleared('car', { isHonking: true, isFacingAway: true })).toBe(0);
  });

  // Seeds with cars, a bus and scooters that used to cut through each other.
  it.each([5150, 3, 5])('never swerve into each other, with seed %i', (seed) => {
    const traffic = createTraffic(road, { seed });
    let deepest = 0;
    const sharpest = { calm: 0, rash: 0 };
    for (let i = 0; i < 90 / dt; i++) {
      const rickshaw = { ...road.at(60 + i * dt * 8, 0), speed: 8 };
      if (i % 30 === 0) traffic.honk(rickshaw);
      // Nobody is told where the rickshaw is, so only the horn moves them.
      traffic.update(dt);
      const present = traffic.vehicles
        .filter(({ isAway }) => !isAway)
        .map((vehicle) => ({ ...vehicle, ...traffic.getPlacement(vehicle) }));
      for (const { turnRate, speed, previous, size } of present) {
        const habits = size.habits ?? 'calm';
        const cornering = turnRate * speed - previous.turnRate * previous.speed;
        // Stopping at once behind somebody may jolt them.
        if (previous.speed - speed > 0.2) continue;
        sharpest[habits] = Math.max(sharpest[habits], Math.abs(cornering));
      }
      if (i % 5 > 0) continue;
      present.forEach((vehicle, index) => {
        for (const other of present.slice(index + 1)) {
          deepest = Math.max(deepest, getPushOut(vehicle, other)?.depth ?? 0);
        }
      });
    }
    // A brush this light cannot be seen.
    expect(deepest).toBeLessThan(0.05);
    expect(sharpest.calm).toBeLessThan(0.3);
    expect(sharpest.rash).toBeLessThan(0.5);
  });
});
