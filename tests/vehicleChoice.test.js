import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, expect, test } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { BIKE, PHYSICS, RICKSHAW } from '../shared/config.js';
import { getPlayerSize } from '../shared/playerSize.js';
import { cleanVehicle } from '../shared/vehicles.js';

beforeAll(() => RAPIER.init());

// Drives flat out for some seconds and returns the speed.
function driveFlatOut(world, driving) {
  for (let i = 0; i < 20 / PHYSICS.timestep; i++) {
    driving.update({ throttle: 1, brake: 0, steer: 0 }, PHYSICS.timestep);
    world.step();
  }
  return driving.getState().speed;
}

test('changing to a bike and back leaves one body with the right numbers', () => {
  const world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
  world.timestep = PHYSICS.timestep;
  const driving = createDriving(world);
  const bodies = world.bodies.len();
  driving.changeVehicle(BIKE);
  expect(world.bodies.len()).toBe(bodies);
  expect(driving.getState().speed).toBeCloseTo(0);
  expect(getPlayerSize(driving.getState()).halfWidth).toBe(BIKE.halfWidth);
  expect(driving.getWeight().mass).toBe(BIKE.mass);
  expect(driveFlatOut(world, driving)).toBeCloseTo(BIKE.maxSpeed, 0);
  driving.changeVehicle(RICKSHAW);
  expect(driving.getState().speed).toBeCloseTo(0);
  expect(driveFlatOut(world, driving)).toBeCloseTo(RICKSHAW.maxSpeed, 0);
});

test('a state from the network has the size of a rickshaw', () => {
  expect(getPlayerSize({ x: 0, z: 0 })).toEqual({
    halfWidth: RICKSHAW.halfWidth,
    halfLength: RICKSHAW.halfLength
  });
});

test('an unknown saved vehicle becomes a rickshaw', () => {
  expect(cleanVehicle('bike')).toBe('bike');
  expect(cleanVehicle('tank')).toBe('auto');
  expect(cleanVehicle(undefined)).toBe('auto');
});
