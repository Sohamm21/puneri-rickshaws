import { describe, expect, it } from 'vitest';
import { createSuspension } from '../client/rickshaw/suspension.js';
import { createVehicleBounce } from '../client/world/traffic/vehicleBounce.js';
import { PHYSICS, RICKSHAW, TRAFFIC } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { getBreakerHeight } from '../shared/street/speedBreakers.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const dt = PHYSICS.timestep;
const { road, speedBreakers } = loadMap();
const onRoad = speedBreakers.filter(({ lane }) => lane === null);
const heightAt = (x, z) => getBreakerHeight(speedBreakers, x, z);

// Drives a rickshaw straight over the first breaker of a kind at a steady speed.
function rideOver(kind, speed) {
  const { distance } = onRoad.find((breaker) => breaker.kind === kind);
  const hits = [];
  const suspension = createSuspension({
    getBreakerHeight: heightAt,
    onHit: (hit) => hits.push(hit)
  });
  const result = { hits, lift: 0, roll: 0, deepest: 0, lowest: 0, highest: 0 };
  for (let along = -6; along < 14; along += speed * dt) {
    const place = { ...road.at(distance + along), y: 0, speed };
    suspension.update(place, [], dt);
    const { lift, pitch, roll, wheels } = suspension.read(1);
    result.lift = Math.max(result.lift, lift);
    // The back of the body, which is what the player looks at.
    const tail = lift - (pitch * RICKSHAW.wheelbase) / 2;
    result.lowest = Math.min(result.lowest, tail);
    result.highest = Math.max(result.highest, tail);
    result.roll = Math.max(result.roll, Math.abs(roll));
    const back = -RICKSHAW.wheelbase / 2;
    const ground = heightAt(
      place.x + Math.sin(place.yaw) * back,
      place.z + Math.cos(place.yaw) * back
    );
    const wheel = lift - back * pitch + wheels.front;
    result.deepest = Math.max(result.deepest, ground - wheel);
  }
  result.speedLost = 1 - hits.reduce((left, hit) => left * (1 - hit.speedLost), 1);
  result.shaking = result.highest - result.lowest;
  return result;
}

describe('driving the rickshaw over speed breakers', () => {
  it('rises gently when slow, and jumps off a narrow one when fast', () => {
    const slow = rideOver('narrow', 3);
    const fast = rideOver('narrow', RICKSHAW.maxSpeed);
    expect(slow.lift).toBeGreaterThan(0.03);
    expect(slow.lift).toBeLessThan(0.08);
    expect(slow.speedLost).toBeLessThan(0.01);
    expect(fast.lift).toBeGreaterThan(0.11);
    expect(fast.lift).toBeLessThan(0.25);
  });

  it('bounces harder the faster it goes', () => {
    const [crawling, normal, fast] = [5, 8, 14].map(
      (speed) => rideOver('narrow', speed).shaking
    );
    expect(normal).toBeGreaterThan(crawling * 1.3);
    expect(fast).toBeGreaterThan(normal * 1.5);
  });

  it('costs a little speed, most over a narrow one', () => {
    const [narrow, wide, rumble] = ['narrow', 'wide', 'rumble'].map(
      (kind) => rideOver(kind, RICKSHAW.usualSpeed).speedLost
    );
    expect(narrow).toBeGreaterThan(0.04);
    expect(narrow).toBeLessThan(0.2);
    expect(wide).toBeLessThan(narrow / 4);
    expect(rumble).toBeLessThan(narrow / 2);
  });

  it('rattles over rumble strips, enough to be seen', () => {
    const { hits, lift, shaking } = rideOver('rumble', 10);
    expect(hits.length).toBeGreaterThan(5);
    expect(Math.max(...hits.map(({ hardness }) => hardness))).toBeLessThan(0.35);
    expect(shaking).toBeGreaterThan(0.05);
    expect(lift).toBeLessThan(0.12);
  });

  it('never turns or rolls it, nor lets a wheel sink in', () => {
    for (const kind of ['narrow', 'wide', 'rumble']) {
      for (const speed of [2, 7, RICKSHAW.maxSpeed]) {
        const { hits, roll, deepest } = rideOver(kind, speed);
        expect(hits.every(({ turn }) => turn === 0)).toBe(true);
        expect(roll).toBeLessThan(0.03);
        expect(deepest).toBeLessThan(0.005);
      }
    }
  });
});

describe('traffic at speed breakers', () => {
  it('slows down for each kind, without a jam and with its wheels on top', () => {
    const traffic = createTraffic(road, { speedBreakers });
    const getDepth = (x, z) => -heightAt(x, z);
    const bounces = new Map(
      traffic.vehicles.map((vehicle) => [vehicle, createVehicleBounce(getDepth)])
    );
    const speeds = new Map(onRoad.map((breaker) => [breaker, []]));
    const stoppedFor = new Map();
    let longest = 0;
    let deepest = 0;
    let deepestBus = 0;
    for (let time = 0; time < 120; time += dt) {
      traffic.update(dt);
      for (const vehicle of traffic.vehicles) {
        if (vehicle.isAway) continue;
        const isStopped = vehicle.speed < 0.3;
        stoppedFor.set(vehicle, isStopped ? (stoppedFor.get(vehicle) ?? 0) + dt : 0);
        longest = Math.max(longest, stoppedFor.get(vehicle));
        const { x, z, yaw } = traffic.getPlacement(vehicle);
        const body = bounces.get(vehicle)({ x, z, yaw }, vehicle, dt);
        const back = vehicle.halfLength * 0.68;
        const ground = heightAt(x + Math.sin(yaw) * back, z + Math.cos(yaw) * back);
        // Those that start on top of one need a moment.
        const depth = ground - body.height + back * body.pitch;
        if (time > 2 && vehicle.kind === 'bus') deepestBus = Math.max(deepestBus, depth);
        else if (time > 2) deepest = Math.max(deepest, depth);
        for (const breaker of onRoad) {
          const before = breaker.distance - vehicle.previous.distance;
          const after = breaker.distance - vehicle.distance;
          if (before * after < 0) {
            // Rash riders take them faster, by their haste.
            speeds.get(breaker).push(vehicle.speed / vehicle.habits.breakerHaste);
          }
        }
      }
    }
    for (const [{ kind }, passes] of speeds) {
      expect(passes.length).toBeGreaterThan(10);
      expect(Math.max(...passes)).toBeLessThan(TRAFFIC.speedBreakers.speeds[kind] + 0.7);
    }
    expect(longest).toBeLessThan(15);
    expect(deepest).toBeLessThan(0.06);
    // Its long, soft springs give a little more.
    expect(deepestBus).toBeLessThan(0.075);
  });
});
