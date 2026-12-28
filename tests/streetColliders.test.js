import { describe, expect, it } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createParkedCars } from '../client/world/parkedCars.js';
import { createParkedScooters } from '../client/world/parkedScooters.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { addStreetColliders } from '../client/world/streetColliders.js';
import { PHYSICS, STREET } from '../shared/config.js';
import { angleDifference, clamp } from '../shared/math.js';
import { FC_ROAD } from '../shared/maps/fcRoad/index.js';
import { loadMap } from '../shared/maps/index.js';
import { createMap } from '../shared/street/createMap.js';
import { isNearLane } from '../shared/street/lanes.js';

const MIN_LANE_LENGTH = 40;

describe('street edges', () => {
  const map = loadMap();

  // Everything a rickshaw can run into, except traffic.
  async function createStreetWorld(street = map) {
    const world = await createPhysicsWorld();
    const { road, surfaceHeightAt, layout } = street;
    addStreetColliders(world, street);
    createParkedScooters(world, road, surfaceHeightAt, layout.parkedScooters);
    createParkedCars(world, street, {});
    return world;
  }

  // All the rickshaws share one world, because building the street is the slow part.
  async function driveFullSpeed(spawns, seconds, street = map) {
    const world = await createStreetWorld(street);
    const rickshaws = spawns.map((spawn) => createDriving(world, spawn));
    for (let i = 0; i < seconds / PHYSICS.timestep; i++) {
      for (const rickshaw of rickshaws) {
        rickshaw.update({ throttle: 1, steer: 0 }, PHYSICS.timestep);
      }
      world.step();
    }
    const places = rickshaws.map((rickshaw) => rickshaw.getState());
    world.free();
    return places;
  }

  function spawnOn(path, distance, turn = 0) {
    const place = path.at(distance);
    return { ...place, yaw: place.yaw + turn };
  }

  it('keeps rickshaws on the street or in an open lane', async () => {
    const spawns = [];
    for (let distance = 20; distance < map.road.end; distance += 12) {
      spawns.push(spawnOn(map.road, distance, spawns.length % 2 === 0 ? 1.4 : -1.4));
    }
    const places = await driveFullSpeed(spawns, 4);

    const offsets = places
      .filter(({ x, z }) => !isNearLane(map.lanes, x, z, 1))
      .map(({ x, z }) => Math.abs(map.road.nearest(x, z).offset));
    expect(Math.max(...offsets)).toBeLessThan(STREET.boundaryOffset + 0.2);
    // Proves they really drove to the edge instead of stopping early.
    expect(Math.max(...offsets)).toBeGreaterThan(STREET.boundaryOffset - 1.5);
  });

  it('usually gets away from the street edge without reversing', async () => {
    const world = await createStreetWorld();
    const moved = [];
    for (const turn of [-1, -0.5, -0.2, 0.2, 0.5, 1]) {
      // Too far apart to meet, so these can all drive at once.
      const rickshaws = [100, 200, 300, 420, 560, 700].map((distance) =>
        createDriving(world, spawnOn(map.road, distance, turn))
      );
      const drive = (seconds, steer) => {
        for (let i = 0; i < seconds / PHYSICS.timestep; i++) {
          for (const rickshaw of rickshaws) {
            rickshaw.update({ throttle: 1, steer }, PHYSICS.timestep);
          }
          world.step();
        }
        return rickshaws.map((rickshaw) => rickshaw.getState());
      };
      const against = drive(4, 0);
      const after = drive(4, -Math.sign(turn));
      after.forEach(({ x, z }, i) =>
        moved.push(Math.hypot(x - against[i].x, z - against[i].z))
      );
    }
    world.free();
    expect(moved).toHaveLength(36);
    // Some still end up wedged nose first between parked scooters, as in real life.
    const freed = moved.filter((metres) => metres > 3).length;
    expect(freed / moved.length).toBeGreaterThan(0.75);
  });

  // Steers towards a point a little way ahead on the lane, as a player would.
  function steerAlong(path, { x, z, yaw }) {
    const { distance } = path.nearest(x, z);
    const target = path.at(distance + 7);
    const wantedYaw = Math.atan2(x - target.x, z - target.z);
    return clamp(angleDifference(yaw, wantedYaw) * 3, -1, 1);
  }

  it('has no side street blocked: every lane can be driven to its end', async () => {
    const world = await createStreetWorld();
    const drivers = map.lanes.map(({ path }) => ({
      path,
      rickshaw: createDriving(world, path.at(2)),
      farthest: 0
    }));
    for (let time = 0; time < 16; time += PHYSICS.timestep) {
      for (const driver of drivers) {
        const { path, rickshaw } = driver;
        const state = rickshaw.getState();
        const { distance } = path.nearest(state.x, state.z);
        driver.farthest = Math.max(driver.farthest, distance);
        const throttle = state.speed < 8 ? 1 : 0;
        rickshaw.update({ throttle, steer: steerAlong(path, state) }, PHYSICS.timestep);
      }
      world.step();
    }
    world.free();
    const reached = drivers.map(({ farthest }) => farthest);
    map.lanes.forEach(({ path, end }, i) => {
      // A barricade close to FC Road would look like a blocked lane.
      if (end !== null) expect(end).toBeGreaterThan(MIN_LANE_LENGTH);
      expect(reached[i]).toBeGreaterThan((end ?? path.length) - 6);
      if (end !== null) expect(reached[i]).toBeLessThan(end);
    });
    expect(map.lanes).toHaveLength(14);
  });

  it('lets rickshaws drive on past both ends of FC Road', async () => {
    const places = await driveFullSpeed(
      [spawnOn(map.road, 900), spawnOn(map.road, 50, Math.PI)],
      6
    );
    for (const { x, z } of places) expect(map.network.isNearRoute(x, z)).toBe(true);
  });

  it('stops rickshaws at both ends of a road that leads nowhere', async () => {
    const closed = createMap({ ...FC_ROAD, openEnds: {}, routes: [], trips: [] });
    const places = await driveFullSpeed(
      [spawnOn(map.road, 900), spawnOn(map.road, 50, Math.PI)],
      6,
      closed
    );
    const [north, south] = places.map(({ x, z }) => map.road.nearest(x, z));
    expect(north.distance).toBeLessThan(map.road.end);
    expect(north.distance).toBeGreaterThan(map.road.end - 5);
    expect(south.distance).toBeGreaterThan(map.road.start);
    expect(south.distance).toBeLessThan(map.road.start + 5);
  });
});
