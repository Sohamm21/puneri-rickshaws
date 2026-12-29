import { beforeEach, describe, expect, it } from 'vitest';
import { createDriving, getSteerAngle } from '../client/rickshaw/driving.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { BIKE, PHYSICS, RICKSHAW } from '../shared/config.js';
import { getBelievedSpeed } from '../shared/vehicles.js';

describe('driving', () => {
  let world;
  let driving;

  beforeEach(async () => {
    world = await createPhysicsWorld();
    driving = createDriving(world);
  });

  function drive(seconds, throttle, steer) {
    for (let i = 0; i < Math.round(seconds / PHYSICS.timestep); i++) {
      driving.update({ throttle, steer }, PHYSICS.timestep);
      world.step();
    }
    return driving.getState();
  }

  it('drives straight ahead, quickly up to its usual speed', () => {
    const state = drive(2.6, 1, 0);
    expect(state.speed).toBeGreaterThan(RICKSHAW.usualSpeed);
    expect(state.z).toBeLessThan(-20);
    expect(state.x).toBeCloseTo(0, 2);
    expect(state.y).toBeCloseTo(0, 1);
  });

  it('slows down but keeps going after hitting someone', () => {
    const { speed } = drive(4, 1, 0);
    driving.loseSpeed(0.5);
    expect(driving.getState().speed).toBeCloseTo(speed / 2, 1);
  });

  it('swerves a little after hitting a pothole, then drives straight on', () => {
    drive(3, 1, 0);
    driving.hitBump({ speedLost: 0.1, turn: 0.8 });
    const swerved = drive(1.5, 1, 0).yaw;
    expect(swerved).toBeGreaterThan(0.08);
    expect(swerved).toBeLessThan(0.3);
    expect(drive(0.5, 1, 0).yaw).toBeCloseTo(swerved, 2);
  });

  it('returns to where it started, standing still and upright', () => {
    drive(3, 1, 1);
    driving.returnToStart();
    const { x, z, yaw, speed, tilt } = driving.getState();
    for (const value of [x, z, yaw, speed, tilt]) expect(value).toBeCloseTo(0);
  });

  it('brakes to a stop, then reverses', () => {
    drive(4, 1, 0);
    expect(drive(3, -1, 0).speed).toBeCloseTo(-RICKSHAW.maxReverseSpeed, 1);
  });

  it('stops on the brake without reversing, even with the throttle held', () => {
    drive(4, 1, 0);
    for (let i = 0; i < Math.round(3 / PHYSICS.timestep); i++) {
      driving.update({ throttle: 1, steer: 0, brake: 1 }, PHYSICS.timestep);
      world.step();
    }
    expect(driving.getState().speed).toBeCloseTo(0, 1);
  });

  it('turns left and lifts onto two wheels, leaning right, at speed', () => {
    drive(3, 1, 0);
    const state = drive(0.8, 1, 1);
    expect(state.yaw).toBeGreaterThan(0.3);
    expect(state.tilt).toBeGreaterThan(0.02);
  });

  it('keeps three wheels down in a slow turn', () => {
    drive(0.5, 1, 0);
    expect(Math.abs(drive(0.3, 0, 1).tilt)).toBeLessThan(0.02);
  });

  it('keeps three wheels down in a sharp turn at half speed', () => {
    drive(1.2, 1, 0);
    expect(Math.abs(drive(1, 0, 1).tilt)).toBeLessThan(0.02);
  });

  it('keeps three wheels down when only steering a little at top speed', () => {
    drive(4, 1, 0);
    // Taps to change lanes, first left and then right.
    for (const steer of [1, 0, -1, 0]) {
      expect(Math.abs(drive(0.2, 1, steer).tilt)).toBeLessThan(0.02);
    }
    expect(Math.abs(drive(1, 1, 0.6).tilt)).toBeLessThan(0.02);
  });

  it('never leans too far, however wildly it is steered', () => {
    let furthest = 0;
    for (const seconds of [0.3, 0.5, 0.8, 1.2, 3]) {
      driving.returnToStart();
      drive(3, 1, 0);
      for (let i = 0; i < 8; i++) {
        for (let time = 0; time < seconds; time += 0.05) {
          const { tilt } = drive(0.05, 1, i % 2 === 0 ? 1 : -1);
          furthest = Math.max(furthest, Math.abs(tilt));
        }
      }
    }
    // Between 4 and 10 degrees.
    expect(furthest).toBeGreaterThan(0.07);
    expect(furthest).toBeLessThan(0.175);
  });

  it('settles level after the turn ends', () => {
    drive(3, 1, 0);
    drive(1, 1, -1);
    expect(drive(1, 1, 0).tilt).toBe(0);
  });
});

describe.each([
  ['auto', RICKSHAW],
  ['bike', BIKE]
])('a clean run on an %s', (id, vehicle) => {
  let world;
  let driving;

  beforeEach(async () => {
    world = await createPhysicsWorld();
    driving = createDriving(world, undefined, vehicle);
  });

  // The speed after driving flat out for some seconds.
  function drive(seconds, steer = 0) {
    for (let i = 0; i < Math.round(seconds / PHYSICS.timestep); i++) {
      driving.update({ throttle: 1, steer }, PHYSICS.timestep);
      world.step();
    }
    return driving.getState().speed;
  }

  // Seconds until it is that fast again.
  function winBack(speed) {
    let time = 0;
    while (driving.getState().speed < speed && time < 60) {
      drive(PHYSICS.timestep);
      time += PHYSICS.timestep;
    }
    return time;
  }

  it('keeps building speed, slower and slower, up to what the server believes', () => {
    const [early, later, late] = [4, 6, 10].map((seconds) => drive(seconds));
    expect(early).toBeGreaterThan(vehicle.usualSpeed);
    expect(later - early).toBeGreaterThan(0.4);
    expect(late).toBeGreaterThan(later);
    const last = drive(60);
    expect(last).toBeGreaterThan(vehicle.maxSpeed - 0.1);
    expect(last).toBeLessThanOrEqual(vehicle.maxSpeed + 0.001);
    expect(last).toBeLessThan(getBelievedSpeed(id));
  });

  it('is spoiled for seconds by a pothole', () => {
    const before = drive(15);
    driving.hitBump({ speedLost: 0.1, turn: 0 });
    expect(winBack(before - 0.1)).toBeGreaterThan(5);
  });

  it('survives a gentle bend, but not a hard turn', () => {
    const before = drive(15);
    expect(drive(2, 0.25)).toBeGreaterThan(before - 0.1);
    const after = drive(2, 1);
    expect(after).toBeLessThan(vehicle.usualSpeed + 0.5);
    expect(after).toBeGreaterThan(vehicle.usualSpeed - 0.5);
  });

  it('is cut short by smoke, and goes on after it', () => {
    drive(15);
    driving.limitSpeed(10);
    expect(drive(2)).toBeCloseTo(10, 1);
    driving.limitSpeed(Infinity);
    expect(drive(3)).toBeGreaterThan(vehicle.usualSpeed);
  });

  it('turns no harder at top speed than at its usual speed', () => {
    const getSidewards = (speed) =>
      (speed ** 2 / vehicle.wheelbase) * Math.tan(getSteerAngle(speed, vehicle));
    const usual = getSidewards(vehicle.usualSpeed);
    expect(getSidewards(vehicle.maxSpeed)).toBeCloseTo(usual, 3);
  });
});
