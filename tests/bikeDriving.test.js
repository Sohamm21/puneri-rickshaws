import { beforeEach, describe, expect, it } from 'vitest';
import { getFootDown } from '../client/bike/lean.js';
import { createDriving } from '../client/rickshaw/driving.js';
import { createEngine } from '../client/rickshaw/engine.js';
import { createRideHeight } from '../client/rickshaw/rideHeight.js';
import { createSuspension } from '../client/rickshaw/suspension.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { BIKE } from '../shared/config.js';
import { PHYSICS, RICKSHAW } from '../shared/config.js';

const dt = PHYSICS.timestep;
const ORIGIN = { x: 0, z: 0, yaw: 0 };

describe('driving a bike', () => {
  let world;
  let bike;

  beforeEach(async () => {
    world = await createPhysicsWorld();
    bike = createDriving(world, ORIGIN, BIKE);
  });

  // Drives with the same controls for some seconds. Returns the state after each step.
  function drive(seconds, controls, vehicle = bike) {
    const states = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      vehicle.update({ throttle: 0, steer: 0, ...controls }, dt);
      world.step();
      states.push(vehicle.getState());
    }
    return states;
  }

  it('is about a fifth faster than the rickshaw, and gets there sooner', () => {
    const rickshaw = createDriving(world, { x: 20, z: 0, yaw: 0 });
    const early = drive(1, { throttle: 1 }).at(-1).speed;
    expect(early).toBeGreaterThan(drive(1, { throttle: 1 }, rickshaw).at(-1).speed);
    const last = drive(14, { throttle: 1 }).at(-1);
    const slower = drive(15, { throttle: 1 }, rickshaw).at(-1);
    expect(last.speed / slower.speed).toBeGreaterThan(1.18);
    expect(last.speed / slower.speed).toBeLessThan(1.27);
    expect(last.x).toBeCloseTo(0, 2);
  });

  it('brakes to a stop, softer with half the brake', () => {
    drive(4, { throttle: 1 });
    expect(drive(0.5, { brake: 0.5 }).at(-1).speed).toBeGreaterThan(12);
    expect(drive(1.9, { brake: 1 }).at(-1).speed).toBeCloseTo(0, 2);
  });

  it('goes back no faster than the rider can push it with his feet', () => {
    const speeds = drive(3, { throttle: -1 }).map(({ speed }) => speed);
    expect(speeds.at(-1)).toBeCloseTo(-BIKE.maxReverseSpeed, 2);
    expect(Math.min(...speeds)).toBeGreaterThan(-BIKE.maxReverseSpeed - 0.05);
  });

  // How many radians the nose may dip, and how far the tail may come up. The spring keeps the wheel down for `droop`, and
  // a deep hole at top speed throws the tail up by 9 centimetres even without braking.
  it.each([
    ['on a level road', () => 0, 0.07, BIKE.suspension.droop],
    ['through a pothole', (x, z) => (z < -45 && z > -45.6 ? 0.08 : 0), 0.14, 0.16]
  ])(
    'does not go up on its front wheel when it brakes hard %s',
    (name, getHoleDepth, mostDip, mostUp) => {
      drive(4, { throttle: 1 });
      const start = bike.getState().z + 44;
      const suspension = createSuspension(
        { getHoleDepth: (x, z) => getHoleDepth(x, z - start) },
        BIKE
      );
      for (const state of drive(2.5, { brake: 1 })) {
        suspension.update(state, [], dt);
        const { lift, pitch } = suspension.read(1);
        expect(pitch).toBeGreaterThan(-mostDip);
        expect(lift - (pitch * BIKE.wheelbase) / 2).toBeLessThan(mostUp);
      }
    }
  );

  it('turns round in less room than the rickshaw at lane speed', () => {
    // How far it gets ahead before it has turned a quarter.
    const measureTurn = (vehicle, start) => {
      while (vehicle.getState().speed < 7) drive(dt, { throttle: 1 }, vehicle);
      const from = vehicle.getState().z;
      const isTurning = () => Math.abs(vehicle.getState().yaw) < Math.PI / 2;
      for (let time = 0; isTurning() && time < 5; time += dt) {
        drive(dt, { throttle: vehicle.getState().speed < 7 ? 1 : 0, steer: 1 }, vehicle);
      }
      expect(isTurning(), start).toBe(false);
      return from - vehicle.getState().z;
    };
    const rickshaw = createDriving(world, { x: 40, z: 0, yaw: 0 });
    const room = measureTurn(bike, 'bike');
    expect(room).toBeLessThan(measureTurn(rickshaw, 'rickshaw'));
    expect(room).toBeLessThan(6.5);
  });

  it('leans into the turn, to about 30 degrees at most', () => {
    drive(3, { throttle: 1 });
    const left = drive(1.5, { throttle: 1, steer: 1 });
    expect(left.at(-1).yaw).toBeGreaterThan(0);
    expect(left.at(-1).tilt).toBeLessThan(-0.45);
    const right = drive(2, { throttle: 1, steer: -1 });
    expect(right.at(-1).tilt).toBeGreaterThan(0.45);
    const furthest = Math.max(...[...left, ...right].map(({ tilt }) => Math.abs(tilt)));
    expect(furthest).toBeLessThanOrEqual(BIKE.lean.most);
  });

  it('leans smoothly, without a jump or shaking', () => {
    drive(3, { throttle: 1 });
    const states = [1, -1, 0].flatMap((steer) => drive(1.2, { throttle: 1, steer }));
    const steps = states.slice(1).map(({ tilt }, i) => tilt - states[i].tilt);
    // Less than 3 degrees a step, even when thrown from one side to the other.
    expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.05);
    const reversals = steps.filter(
      (step, i) => i > 0 && step * steps[i - 1] < 0 && Math.abs(step) > 1e-4
    );
    expect(reversals.length).toBeLessThanOrEqual(3);
    expect(states.at(-1).tilt).toBeCloseTo(0, 1);
  });

  it('rests on the left foot when standing, and is upright once it rolls', () => {
    expect(drive(1, {}).at(-1).tilt).toBeCloseTo(BIKE.lean.standing, 3);
    expect(getFootDown(0, BIKE.lean)).toBe(1);
    expect(drive(2, { throttle: 1 }).at(-1).tilt).toBeCloseTo(0, 2);
    expect(getFootDown(5, BIKE.lean)).toBe(0);
    drive(3, { brake: 1 });
    expect(drive(1, {}).at(-1).tilt).toBeCloseTo(BIKE.lean.standing, 2);
  });

  it('tells how hard a wall stopped it, and nothing on an open road', () => {
    const open = drive(2, { throttle: 1, steer: 0.5 });
    expect(open).not.toHaveLength(0);
    expect(Math.hypot(bike.getStruck().x, bike.getStruck().z)).toBeLessThan(0.01);

    const { x, z, yaw, speed } = bike.getState();
    const wall = createDriving(
      world,
      { x: x - Math.sin(yaw) * 4, z: z - Math.cos(yaw) * 4, yaw },
      { ...BIKE, mass: 1e6 }
    );
    let hardest = 0;
    for (let i = 0; i < 60; i++) {
      wall.update({ throttle: 0, steer: 0 }, dt);
      drive(dt, { throttle: 1 });
      const struck = bike.getStruck();
      hardest = Math.max(hardest, Math.hypot(struck.x, struck.z));
    }
    expect(hardest).toBeGreaterThan(speed * 0.7);
  });
});

describe('the wheels of a bike', () => {
  const holeAt = (middle) => (x, z) =>
    Math.abs(x - middle) < 0.5
      ? 0.12 * Math.min(1, Math.max(0, (0.6 - Math.abs(z)) / 0.2))
      : 0;

  // Rides north over a hole at z = 0. Returns the hits and the poses.
  function rideOver(getHoleDepth, speed, vehicle = BIKE) {
    const hits = [];
    const poses = [];
    const suspension = createSuspension(
      { getHoleDepth, onHit: (hit) => hits.push(hit) },
      vehicle
    );
    for (let time = 0; time < 6; time += dt) {
      const state = { x: 0, y: 0, z: 5 - speed * time, yaw: 0, speed, steer: 0, tilt: 0 };
      suspension.update(state, [], dt);
      poses.push(suspension.read(1));
    }
    const furthestRoll = Math.max(...poses.map(({ roll }) => Math.abs(roll)));
    return { hits, furthestRoll, last: poses.at(-1) };
  }

  it('are two, and both hit a hole in the middle', () => {
    const { hits, last } = rideOver(holeAt(0), 10);
    expect(hits.map(({ wheel }) => wheel)).toEqual(['front', 'rear']);
    expect(Object.keys(last.wheels)).toEqual(['front', 'rear']);
  });

  it('wobble more the faster it goes, then settle upright', () => {
    const [slow, fast] = [4, BIKE.maxSpeed].map((speed) => rideOver(holeAt(0.3), speed));
    expect(fast.furthestRoll).toBeGreaterThan(slow.furthestRoll * 2);
    expect(fast.furthestRoll).toBeGreaterThan(0.04);
    expect(fast.furthestRoll).toBeLessThan(0.25);
    for (const key of ['lift', 'pitch', 'roll']) expect(fast.last[key]).toBeCloseTo(0, 3);
  });

  it('are thrown to the side harder than the front wheel of a rickshaw', () => {
    const [bike, rickshaw] = [BIKE, RICKSHAW].map((vehicle) =>
      Math.abs(rideOver(holeAt(0.45), 14, vehicle).hits[0].turn)
    );
    expect(bike).toBeGreaterThan(0);
    expect(bike).toBeGreaterThan(rickshaw);
  });

  it('stay upright on a road that slopes sideways', () => {
    const apply = createRideHeight((x) => x * 0.1, BIKE);
    expect(apply({ x: 1, y: 0, z: 0, yaw: 0 }, 1)).toMatchObject({ crossfall: 0 });
  });
});

describe('the engine of a bike', () => {
  it('goes through all its gears and stays below its top revs', () => {
    const engine = createEngine(BIKE, BIKE.engine);
    let drops = 0;
    let previous = 0;
    for (let speed = 0; speed < BIKE.maxSpeed; speed += BIKE.acceleration * dt) {
      const { revs } = engine.update(speed, { throttle: 1, brake: 0 }, dt);
      if (revs < previous) drops++;
      previous = revs;
      expect(revs).toBeLessThanOrEqual(BIKE.engine.topRevs);
    }
    expect(drops).toBeGreaterThanOrEqual(BIKE.engine.gearTopSpeeds.length - 1);
  });
});
