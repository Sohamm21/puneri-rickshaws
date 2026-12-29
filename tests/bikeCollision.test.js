import { PerspectiveCamera } from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, describe, expect, it } from 'vitest';
import { createRiderShift } from '../client/bike/lean.js';
import { createDriving } from '../client/rickshaw/driving.js';
import { createChaseCamera } from '../client/world/chaseCamera.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { createTrafficContact } from '../client/world/traffic/trafficContact.js';
import { createBikeFall, getHitChange, judgeHit } from '../shared/bikeFall.js';
import { BIKE, CAMERA, PHYSICS, RICKSHAW } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const dt = PHYSICS.timestep;
const { road } = loadMap();
const PLACE = 220;
const SLOW = 5.4;

describe('a bike that hits something', () => {
  let world;
  afterEach(() => {
    world?.free();
    world = null;
  });

  // Rides into the back of a scooter that goes at `otherSpeed`. Returns the first accident, and how
  // fast both of them are right after it.
  async function rideInto(speed, otherSpeed, vehicle = BIKE) {
    world = await createPhysicsWorld();
    const traffic = createTraffic(road);
    const scooter = traffic.vehicles.find(
      ({ kind, isWrongWay }) => kind === 'scooter' && !isWrongWay
    );
    traffic.vehicles.splice(0, traffic.vehicles.length, scooter);
    Object.assign(scooter, {
      distance: PLACE + 6,
      offset: 0,
      wantedOffset: 0,
      homeOffset: 0,
      speed: otherSpeed,
      cruiseSpeed: Math.max(otherSpeed, 0.01)
    });
    const start = road.at(PLACE);
    const driving = createDriving(world, start, vehicle);
    const velocity = { x: -Math.sin(start.yaw) * speed, z: -Math.cos(start.yaw) * speed };
    driving.takeHit({ push: velocity, turn: 0 });
    const impacts = [];
    const contact = createTrafficContact(traffic, driving, (_, impact) =>
      impacts.push(impact)
    );
    for (let i = 0; i < 4 / dt && impacts.length === 0; i++) {
      const throttle = driving.getState().speed < speed ? 1 : 0;
      driving.update({ throttle, steer: 0 }, dt);
      traffic.update(dt, { rickshaws: [driving.getState()] });
      world.step();
      contact(dt);
    }
    return { impact: impacts[0], own: driving.getState().speed, scooter };
  }

  it('shoves a scooter on, and is slowed down as much', async () => {
    const { impact, own, scooter } = await rideInto(14, 6);
    expect(impact.vehicle.isUpright).toBe(true);
    expect(scooter.isAway).toBe(false);
    expect(own).toBeGreaterThan(8.5);
    expect(own).toBeLessThan(11);
    expect(scooter.speed).toBeGreaterThan(9.5);
    expect(scooter.speed).toBeLessThan(12);
  });

  it('knocks a scooter down only when it is really hard', async () => {
    const { impact, scooter } = await rideInto(16, 0);
    expect(impact.vehicle.isUpright).toBe(false);
    expect(scooter.isDown).toBe(true);
  });

  it('leaves it to a rickshaw to knock over every scooter that it hits', async () => {
    const { impact, scooter } = await rideInto(12, 6, RICKSHAW);
    expect(impact.vehicle.isUpright).toBe(false);
    expect(scooter.isDown).toBe(true);
  });

  it('never goes over below about 20 km/h, whatever it hits', () => {
    for (let angle = 0; angle < Math.PI; angle += 0.1) {
      const away = { x: Math.sin(angle), z: Math.cos(angle) };
      const change = getHitChange({ closing: SLOW - 0.05, away, otherMass: Infinity });
      expect(judgeHit(change, 0, BIKE.fall).result).toBe('wobble');
    }
  });

  // Rides at `speed` into a long wall that runs at `degrees` to its path. Returns 'fall', 'wobble' or 'none'.
  async function rideIntoWall(speed, degrees) {
    world = await createPhysicsWorld();
    const angle = (degrees * Math.PI) / 180;
    const thick = 0.5;
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(thick, 2, 40)
        .setTranslation(-Math.cos(angle) * thick, 2, -Math.sin(angle) * thick)
        .setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) })
    );
    const driving = createDriving(world, { x: 0, z: 6, yaw: 0 }, BIKE);
    driving.takeHit({ push: { x: 0, z: -speed }, turn: 0 });
    const fall = createBikeFall();
    const results = new Set();
    for (let i = 0; i < 1.5 / dt; i++) {
      driving.update(
        { throttle: driving.getState().speed < speed ? 1 : 0, steer: 0 },
        dt
      );
      world.step();
      results.add(fall.hit(driving.getStruck(), driving.getState()));
      fall.update(driving.getState().speed, dt);
    }
    return ['fall', 'wobble', 'none'].find((result) => results.has(result));
  }

  it.each([
    [10, BIKE.maxSpeed],
    [20, BIKE.maxSpeed],
    [30, BIKE.usualSpeed]
  ])('scrapes along a wall at %i degrees at %d m/s', async (angle, speed) => {
    expect(await rideIntoWall(speed, angle)).toBe('wobble');
  });

  it.each([
    [90, 11, 14],
    [60, 11, 15],
    [45, 11, 15]
  ])('goes down at %i degrees only when it is fast', async (angle, slow, fast) => {
    expect(await rideIntoWall(slow, angle)).toBe('wobble');
    world.free();
    expect(await rideIntoWall(fast, angle)).toBe('fall');
  });

  it('is felt once, and not while it only pushes against it', async () => {
    world = await createPhysicsWorld();
    const driving = createDriving(world, { x: 0, z: 0, yaw: 0 }, BIKE);
    createDriving(world, { x: 0, z: -4, yaw: Math.PI / 2 }, { ...BIKE, mass: 1e6 });
    const felt = [];
    let fastest = 0;
    for (let i = 0; i < 3 / dt; i++) {
      fastest = Math.max(fastest, driving.getState().speed);
      driving.update({ throttle: 1, steer: 0 }, dt);
      world.step();
      const { x, z } = driving.getStruck();
      if (Math.hypot(x, z) >= BIKE.fall.leastWobble) felt.push(Math.hypot(x, z));
    }
    expect(felt).toHaveLength(1);
    // No more than the speed that it came with, up to the pull of one step.
    expect(felt[0]).toBeLessThan(fastest + BIKE.acceleration * dt * 1.5);
  });
});

describe('how a bike looks while it moves', () => {
  it('has a rider who goes into the bend, forward on the gas and back on the brakes', () => {
    const shift = createRiderShift(BIKE.lean);
    let speed = 0;
    const ride = (lean, acceleration) => {
      let now;
      for (let i = 0; i < 60; i++) {
        speed += acceleration / 60;
        now = { ...shift({ lean, speed }, 1 / 60) };
      }
      return now;
    };
    expect(ride(0.4, 6).ahead).toBeGreaterThan(0.08);
    expect(ride(0.4, 0).across).toBeGreaterThan(0.1);
    expect(ride(0, -6).ahead).toBeLessThan(-0.08);
    expect(ride(0, 0).ahead).toBeCloseTo(0, 2);
  });

  it('moves off the middle in a bend, with a level horizon, and a rickshaw does not', () => {
    // How far beside the middle of the view it is, straight on and in a bend to the right.
    const look = (view) => {
      const camera = new PerspectiveCamera();
      const chase = createChaseCamera(camera);
      chase.setView(view);
      const still = { isDragging: false, dragX: 0, dragY: 0, scroll: 0 };
      const state = { x: 0, y: 0, z: 0, yaw: 0, speed: 10 };
      const ride = (turn, frames) => {
        for (let i = 0; i < frames; i++) {
          state.yaw -= turn / 60;
          state.x -= (Math.sin(state.yaw) * state.speed) / 60;
          state.z -= (Math.cos(state.yaw) * state.speed) / 60;
          chase.update(state, still, 1 / 60);
        }
        camera.updateMatrixWorld();
        expect(camera.matrixWorld.elements[1]).toBeCloseTo(0, 6);
        return camera.worldToLocal(camera.position.clone().set(state.x, 0, state.z)).x;
      };
      return [ride(0, 120), ride(1, 60)];
    };
    const [straight, bend] = look({ ...CAMERA, ...BIKE.camera });
    expect(bend - straight).toBeGreaterThan(0.4);
    expect(bend - straight).toBeLessThan(BIKE.camera.sideways.most * 1.2);
    for (const beside of look(CAMERA)) expect(beside).toBeCloseTo(0, 6);
  });
});
