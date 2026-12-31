import { describe, expect, it } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { createTrafficContact } from '../client/world/traffic/trafficContact.js';
import { PHYSICS, RICKSHAW } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { getPushOut } from '../shared/street/footprint.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const PLACE = 300;
const dt = PHYSICS.timestep;

describe('touching traffic', () => {
  const { road } = loadMap();

  // One vehicle arrives at full speed right behind a slow rickshaw whose driver lets go. Returns
  // how the rickshaw moved from then on.
  async function hitFromBehind(kind, turn) {
    const world = await createPhysicsWorld();
    const traffic = createTraffic(road);
    const vehicle = traffic.vehicles.find((one) => one.kind === kind && !one.isWrongWay);
    traffic.vehicles.splice(0, traffic.vehicles.length, vehicle);

    const start = road.at(PLACE);
    const driving = createDriving(world, { ...start, yaw: start.yaw + turn });
    const keepOutOfTraffic = createTrafficContact(traffic, driving);
    while (driving.getState().speed < 1.5) {
      driving.update({ throttle: 1, steer: 0 }, dt);
      world.step();
    }
    const before = driving.getState();
    const { distance, offset } = road.nearest(before.x, before.z);
    Object.assign(vehicle, {
      isAway: false,
      distance: distance - vehicle.halfLength - RICKSHAW.halfLength - 0.2,
      offset,
      wantedOffset: offset,
      speed: vehicle.cruiseSpeed
    });

    const result = { topSpeed: 0, deepest: 0, wasReached: false };
    let state = before;
    for (let i = 0; i < 4 / dt; i++) {
      driving.update({ throttle: 0, steer: 0 }, dt);
      traffic.update(dt, { rickshaws: [state] });
      world.step();
      const overlap = getPushOut(
        { ...RICKSHAW, ...driving.getState() },
        { ...vehicle, ...traffic.getPlacement(vehicle) }
      );
      keepOutOfTraffic(dt);
      const after = driving.getState();
      const speed = Math.hypot(after.x - state.x, after.z - state.z) / dt;
      result.topSpeed = Math.max(result.topSpeed, speed);
      result.deepest = Math.max(result.deepest, overlap?.depth ?? 0);
      // Within 10 cm counts as reached, because the driver may stop at the bumper.
      const { halfWidth, halfLength } = vehicle;
      result.wasReached ||= !!getPushOut(
        { ...RICKSHAW, ...after },
        {
          ...traffic.getPlacement(vehicle),
          halfWidth: halfWidth + 0.1,
          halfLength: halfLength + 0.1
        }
      );
      state = after;
    }
    result.moved = Math.hypot(state.x - before.x, state.z - before.z);
    world.free();
    return result;
  }

  it.each([
    ['scooter', 0],
    ['car', 0],
    ['bus', 0],
    ['scooter', 0.8],
    ['car', Math.PI / 2],
    ['bus', Math.PI / 2]
  ])('gives only a small knock when a %s hits it at angle %f', async (kind, turn) => {
    const { topSpeed, deepest, moved, wasReached } = await hitFromBehind(kind, turn);
    expect(wasReached).toBe(true);
    expect(topSpeed).toBeLessThan(4);
    expect(deepest).toBeLessThan(0.2);
    expect(moved).toBeLessThan(2);
  });

  it('stops the rickshaw when it drives into the back of a standing bus', async () => {
    const world = await createPhysicsWorld();
    const { x, z, yaw } = road.at(PLACE);
    const driving = createDriving(world, { x, z, yaw });
    const place = road.at(PLACE + 15);
    const bus = { isAway: false, place, halfWidth: 1.2, halfLength: 4.9 };
    const traffic = { vehicles: [bus], getPlacement: () => place };
    const keepOutOfTraffic = createTrafficContact(traffic, driving);
    for (let i = 0; i < 5 / dt; i++) {
      driving.update({ throttle: 1, steer: 0 }, dt);
      world.step();
      keepOutOfTraffic(dt);
    }
    const state = driving.getState();
    const gap = Math.hypot(state.x - place.x, state.z - place.z);
    expect(gap).toBeGreaterThan(bus.halfLength + RICKSHAW.halfLength - 0.15);
    expect(state.speed).toBeLessThan(0.3);
    world.free();
  });
});
