import { afterEach, describe, expect, it } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createSuspension } from '../client/rickshaw/suspension.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { createFallenScooters } from '../client/world/traffic/fallenScooters.js';
import { PHYSICS } from '../shared/config.js';
import { getVehicleNumbers } from '../shared/vehicles.js';

const dt = PHYSICS.timestep;
let world;
afterEach(() => world.free());

// Drives north at `speed` into a scooter that lies across the road or, with `yaw` 0, along it. The driver keeps the
// throttle open, but never goes faster than that. Returns what was measured until some seconds after the touch.
// `x` is where its wheels stood, and it falls over to its right.
async function driveInto(vehicle, speed, yaw = Math.PI / 2, x = 0) {
  world = await createPhysicsWorld();
  const numbers = getVehicleNumbers(vehicle);
  const driving = createDriving(world, { x: 0, z: 0, yaw: 0 }, numbers);
  const scooters = createFallenScooters(world, () => 0);
  const place = { x, z: -12, yaw };
  scooters.add(
    {},
    {
      place: { ...place, roll: 0 },
      previousPlace: place,
      velocity: { x: 0, z: 0 },
      side: 1,
      turn: 0
    }
  );
  const hits = [];
  const suspension = createSuspension(
    {
      onHit(hit) {
        hits.push(hit);
        driving.hitBump(hit);
      }
    },
    numbers
  );
  const readState = () => ({ ...driving.getState(), vehicle });
  for (let time = 0; time < 2.5; time += dt) {
    world.step();
    scooters.update([], readState(), dt);
  }
  const [from] = scooters.getFootprints();
  driving.takeHit({ push: { x: 0, z: -speed }, turn: 0 });
  const result = { hits, slowest: speed, struck: 0, lift: 0, roll: 0, pitch: 0, sunk: 0 };
  for (let time = 0; time < 12 / speed + 3; time += dt) {
    driving.limitSpeed(speed);
    driving.update({ throttle: 1, steer: 0 }, dt);
    world.step();
    const struck = driving.getStruck();
    const state = readState();
    suspension.update(state, scooters.getClimbed(), dt);
    scooters.update([], state, dt);
    const pose = suspension.read(1);
    result.struck = Math.max(result.struck, Math.hypot(struck.x, struck.z));
    result.slowest = Math.min(result.slowest, driving.getState().speed);
    for (const key of ['lift', 'roll', 'pitch'])
      result[key] = Math.max(result[key], Math.abs(pose[key]));
    result.sunk = Math.min(result.sunk, scooters.getPlaces(1)[0].position.y);
  }
  const [to] = scooters.getFootprints();
  result.moved = Math.hypot(to.x - from.x, to.z - from.z);
  result.isPast = driving.getState().z < to.z - 1;
  result.isClimbed = scooters.getClimbed().length > 0;
  return result;
}

describe('driving into a fallen scooter', () => {
  it.each(['auto', 'bike'])(
    'stops or pushes it with an %s that is slow',
    async (vehicle) => {
      const { hits, struck, slowest } = await driveInto(vehicle, 3);
      expect(hits).toHaveLength(0);
      expect(struck).toBeGreaterThan(0.5);
      expect(slowest).toBeLessThan(2.3);
    }
  );

  it.each([
    ['auto', 8, Math.PI / 2],
    ['auto', 14, Math.PI / 2],
    ['auto', 14, 0],
    ['bike', 8, Math.PI / 2],
    ['bike', 14, Math.PI / 2],
    ['bike', 14, 0, -0.5]
  ])('lets an %s at %s m/s climb over it', async (vehicle, speed, yaw, x) => {
    const result = await driveInto(vehicle, speed, yaw, x);
    // The physics engine does not stop it, only its wheels do.
    expect(result.struck).toBeLessThan(0.05);
    expect(result.hits.length).toBeGreaterThan(0);
    expect(result.hits.every(({ isBike }) => isBike)).toBe(true);
    expect(result.slowest).toBeLessThan(speed * 0.9);
    expect(result.slowest).toBeGreaterThan(speed * 0.55);
    // With only one back wheel on it, an auto rocks more than it rises.
    expect(result.lift + result.roll).toBeGreaterThan(0.08);
    expect(result.lift).toBeLessThan(0.4);
    expect(result.roll).toBeLessThan(0.35);
    expect(result.pitch).toBeLessThan(0.3);
    // The scooter is shoved on a little, stays on the road and is solid again afterwards.
    expect(result.moved).toBeGreaterThan(0.05);
    expect(result.moved).toBeLessThan(3);
    expect(result.sunk).toBeGreaterThan(-0.05);
    expect(result.isPast).toBe(true);
    expect(result.isClimbed).toBe(false);
  });

  it('scrapes past one that the wheels of a bike do not meet', async () => {
    const { hits, struck, isPast } = await driveInto('bike', 14, 0);
    expect(hits).toHaveLength(0);
    expect(struck).toBeGreaterThan(0.5);
    expect(isPast).toBe(true);
  });
});
