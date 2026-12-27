import { Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createParkedScooters } from '../client/world/parkedScooters.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { PARKED_SCOOTER, PHYSICS } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';
import { areTouching } from '../shared/map/footprint.js';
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

describe('a scooter lying on the road', () => {
  it('is driven round by the traffic', () => {
    const { road } = loadFcRoad();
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
