import { Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createParkedScooters } from '../client/world/parkedScooters.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { PARKED_SCOOTER, PHYSICS } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { areTouching } from '../shared/street/footprint.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const dt = PHYSICS.timestep;
// A straight road along z, with the middle at x = 0.
const ROAD = { nearest: (x) => ({ offset: x }) };
const FAR_AWAY = { x: 0, z: 1000 };
// Side by side across the way of a rickshaw that drives towards -z.
const ROW = Array.from({ length: 5 }, (_, i) => ({
  x: 0,
  z: -8 - i * 0.95,
  yaw: Math.PI / 2
}));

describe('parked scooters', () => {
  let world;
  let scooters;
  let rickshaw;
  let onKnock;

  beforeEach(async () => {
    world = await createPhysicsWorld();
    onKnock = vi.fn();
    scooters = createParkedScooters(world, ROAD, () => 0, ROW, onKnock);
    rickshaw = createDriving(world);
  });

  function run(seconds, input, seenFrom) {
    for (let time = 0; time < seconds; time += dt) {
      rickshaw.update({ throttle: 0, steer: 0, ...input }, dt);
      world.step();
      scooters.update(seenFrom ?? rickshaw.getState(), dt);
    }
  }

  // How far over each moved scooter leans, in radians.
  function getLeans() {
    return scooters
      .getMoved(1)
      .map(({ rotation }) =>
        new Vector3(0, 1, 0).applyQuaternion(rotation).angleTo(new Vector3(0, 1, 0))
      );
  }

  it('stand still until something touches them', () => {
    run(3);
    expect(scooters.getMoved(1)).toHaveLength(0);
    expect(scooters.getObstacles()).toHaveLength(0);
    expect(onKnock).not.toHaveBeenCalled();
  });

  it('can be heard being hit and falling, and then go quiet', () => {
    run(1.8, { throttle: 1 });
    run(4, { brake: 1 });
    const strengths = onKnock.mock.calls.map(([strength]) => strength);
    expect(strengths.length).toBeGreaterThan(3);
    expect(strengths.length).toBeLessThan(80);
    expect(Math.max(...strengths)).toBeGreaterThan(0.4);
    onKnock.mockClear();
    run(3, { brake: 1 });
    expect(onKnock).not.toHaveBeenCalled();
  });

  it('knock each other over when the first one is hit', () => {
    run(1.8, { throttle: 1 });
    run(4, { brake: 1 });
    const leans = getLeans();
    expect(leans).toHaveLength(ROW.length);
    expect(leans.filter((lean) => lean > 0.5).length).toBeGreaterThanOrEqual(3);
  });

  it('slow the rickshaw down without lifting it', () => {
    let highest = 0;
    let before = 0;
    for (let i = 0; i < 4 / dt && scooters.getMoved(1).length === 0; i++) {
      before = rickshaw.getState().speed;
      run(dt / 2, { throttle: 1 });
    }
    for (let i = 0; i < 2 / dt; i++) {
      run(dt / 2, { throttle: 1 });
      highest = Math.max(highest, rickshaw.getState().y);
      if (i === 10) expect(rickshaw.getState().speed).toBeLessThan(before * 0.85);
    }
    expect(highest).toBeLessThan(0.01);
  });

  it('are stood up again once nobody is there to see it', () => {
    run(1.8, { throttle: 1 });
    // A scooter that the rickshaw still leans on never comes to rest.
    rickshaw.returnToStart();
    run(PARKED_SCOOTER.returnDelay + 8, { brake: 1 });
    expect(getLeans()).toHaveLength(ROW.length);
    run(1, {}, FAR_AWAY);
    for (const { index, position, rotation } of scooters.getMoved(1)) {
      expect(position.distanceTo(new Vector3(ROW[index].x, 0, ROW[index].z))).toBeCloseTo(
        0
      );
      expect(new Vector3(0, 1, 0).applyQuaternion(rotation).y).toBeCloseTo(1);
    }
    expect(scooters.getMoved(1)).toHaveLength(0);
  });

  it('are all back in place for a new game', () => {
    run(1.8, { throttle: 1 });
    rickshaw.returnToStart();
    scooters.reset();
    expect(Math.max(...getLeans())).toBeCloseTo(0);
    run(2);
    expect(scooters.getMoved(1)).toHaveLength(0);
  });
});

describe('parked scooters far away', () => {
  const NEAR = { x: 0, z: 0 };
  // Several squares away.
  const ELSEWHERE = { x: 0, z: 500 };
  let world;
  let scooters;
  let bodies;

  beforeEach(async () => {
    world = await createPhysicsWorld();
    scooters = createParkedScooters(world, ROAD, () => 0, ROW);
    bodies = [];
    world.bodies.forEach((body) => bodies.push(body));
  });

  // Lets time pass while the player is at `player`.
  function run(seconds, player) {
    for (let time = 0; time < seconds; time += dt) {
      scooters.keepNear(player, scooters.getLoose());
      world.step();
      scooters.update(player, dt);
    }
  }

  const countOn = () => bodies.filter((body) => body.isEnabled()).length;
  // Where each one is and how it is turned, as plain numbers.
  const readPlaces = () =>
    bodies.flatMap((body) => {
      const { x, y, z } = body.translation();
      const turn = body.rotation();
      return [x, y, z, turn.x, turn.y, turn.z, turn.w];
    });
  const furthestFrom = (before) =>
    Math.max(...readPlaces().map((value, i) => Math.abs(value - before[i])));
  // Pushes a scooter over by its handlebars.
  function knock(body) {
    const { x, z } = body.translation();
    body.applyImpulseAtPoint({ x: 0, y: 0, z: 250 }, { x, y: 1, z }, true);
  }

  it('are off, and stand there asleep and unmoved once the player is back', () => {
    const before = readPlaces();
    run(1, ELSEWHERE);
    expect(countOn()).toBe(0);
    run(dt / 2, NEAR);
    expect(countOn()).toBe(ROW.length);
    expect(bodies.every((body) => body.isSleeping())).toBe(true);
    run(1, NEAR);
    expect(furthestFrom(before)).toBeLessThan(1e-6);
    expect(scooters.getMoved(1)).toHaveLength(0);
  });

  it('can be hit in the first step after the player was put beside them', () => {
    run(1, ELSEWHERE);
    const rickshaw = createDriving(world, { x: 0, z: ROW[0].z + 1.75, yaw: 0 });
    for (let i = 0; i < 60; i++) {
      rickshaw.update({ throttle: 1, steer: 0 }, dt);
      run(dt / 2, NEAR);
    }
    expect(scooters.getMoved(1).length).toBeGreaterThan(0);
  });

  it('stay on after they were moved, and fall as if the player were there', () => {
    knock(bodies[0]);
    run(0.2, NEAR);
    run(3, ELSEWHERE);
    expect(bodies[0].isEnabled()).toBe(true);
    const first = scooters.getMoved(1).find(({ index }) => index === 0);
    expect(new Vector3(0, 1, 0).applyQuaternion(first.rotation).y).toBeLessThan(0.5);
  });

  it('go off again once their owner has stood them up', () => {
    const before = readPlaces();
    knock(bodies[0]);
    run(0.2, NEAR);
    run(PARKED_SCOOTER.returnDelay + 10, ELSEWHERE);
    expect(countOn()).toBe(0);
    run(1, NEAR);
    expect(furthestFrom(before)).toBeLessThan(1e-6);
  });

  it('are back in place for a new game, wherever the player is', () => {
    const before = readPlaces();
    knock(bodies[0]);
    run(1, NEAR);
    run(1, ELSEWHERE);
    scooters.reset();
    run(dt / 2, ELSEWHERE);
    expect(countOn()).toBe(0);
    run(1, NEAR);
    expect(countOn()).toBe(ROW.length);
    expect(furthestFrom(before)).toBeLessThan(1e-6);
  });
});

describe('a scooter lying on the road', () => {
  it('is driven round by the traffic', () => {
    const { road } = loadMap();
    const traffic = createTraffic(road);
    const car = traffic.vehicles.find(({ kind }) => kind === 'car');
    traffic.vehicles.splice(0, traffic.vehicles.length, car);
    const obstacle = { ...road.at(300, 0.3), halfWidth: 0.5, halfLength: 0.88 };
    obstacle.yaw += 1;
    Object.assign(car, { isAway: false, distance: 260, offset: 0, wantedOffset: 0 });
    for (let time = 0; time < 20 && car.distance < 320; time += dt) {
      traffic.update(dt, { obstacles: [obstacle] });
      const footprint = { ...car, ...traffic.getPlacement(car) };
      expect(areTouching(footprint, obstacle)).toBe(false);
    }
    expect(car.distance).toBeGreaterThan(320);
  });
});
