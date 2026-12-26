import { describe, expect, it } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { addStreetColliders } from '../client/world/streetColliders.js';
import { PHYSICS, STREET } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';

describe('street edges', () => {
  const map = loadFcRoad();

  // All the rickshaws share one world, because building the street is the slow part.
  async function driveFullSpeed(starts, seconds) {
    const world = await createPhysicsWorld();
    addStreetColliders(world, map);
    const rickshaws = starts.map(({ distance, turn }) => {
      const spawn = map.road.at(distance);
      return createDriving(world, { ...spawn, yaw: spawn.yaw + turn });
    });
    for (let i = 0; i < seconds / PHYSICS.timestep; i++) {
      for (const rickshaw of rickshaws) {
        rickshaw.update({ throttle: 1, steer: 0 }, PHYSICS.timestep);
      }
      world.step();
    }
    const places = rickshaws.map((rickshaw) => {
      const { x, z } = rickshaw.getState();
      return map.road.nearest(x, z);
    });
    world.free();
    return places;
  }

  it('keeps rickshaws on the street, including at side streets and bends', async () => {
    const starts = [];
    for (let distance = 20; distance < STREET.endDistance; distance += 12) {
      starts.push({ distance, turn: starts.length % 2 === 0 ? 1.4 : -1.4 });
    }
    const places = await driveFullSpeed(starts, 4);

    const offsets = places.map(({ offset }) => Math.abs(offset));
    expect(Math.max(...offsets)).toBeLessThan(STREET.boundaryOffset + 0.2);
    // Proves they really drove to the edge instead of stopping early.
    expect(Math.max(...offsets)).toBeGreaterThan(STREET.boundaryOffset - 1.5);
  });

  it('stops rickshaws at both ends', async () => {
    const [north, south] = await driveFullSpeed(
      [
        { distance: 900, turn: 0 },
        { distance: 50, turn: Math.PI }
      ],
      6
    );
    expect(north.distance).toBeLessThan(STREET.endDistance);
    expect(north.distance).toBeGreaterThan(STREET.endDistance - 5);
    expect(south.distance).toBeGreaterThan(STREET.startDistance);
    expect(south.distance).toBeLessThan(STREET.startDistance + 5);
  });
});
