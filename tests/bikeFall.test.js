import { beforeEach, describe, expect, it } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { BIKE } from '../shared/config.js';
import { createBikeFall, getDrawnLean, getHitChange } from '../shared/bikeFall.js';
import { PARKED_SCOOTER, PHYSICS, RICKSHAW } from '../shared/config.js';

const dt = PHYSICS.timestep;
const { downTime, protectedTime, lieAngle } = BIKE.fall;
const NORTH = { yaw: 0, tilt: 0 };
// Directions in which a bike that drives north is pushed.
const TO_RIGHT = { x: 1, z: 0 };
const TO_LEFT = { x: -1, z: 0 };
const BACKWARDS = { x: 0, z: 1 };

describe('hits on a bike', () => {
  let fall;

  beforeEach(() => {
    fall = createBikeFall();
  });

  const hit = (closing, away, otherMass, state = NORTH) =>
    fall.hit(getHitChange({ closing, away, otherMass }), state);

  // Lets time pass, and returns how it is drawn after each step.
  function wait(seconds, speed = 0) {
    const poses = [];
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      fall.update(speed, dt);
      poses.push(fall.read(1));
    }
    return poses;
  }

  it('does not feel the lightest touch', () => {
    expect(hit(0.5, TO_RIGHT, RICKSHAW.mass)).toBe('none');
    expect(wait(1).every(({ wobble }) => wobble === 0)).toBe(true);
  });

  it('wobbles after a light touch, and is steady again soon', () => {
    expect(hit(2.5, TO_RIGHT, RICKSHAW.mass)).toBe('wobble');
    expect(fall.isDown()).toBe(false);
    const poses = wait(2.5);
    const furthest = Math.max(...poses.map(({ wobble }) => Math.abs(wobble)));
    expect(furthest).toBeGreaterThan(0.05);
    expect(furthest).toBeLessThan(0.3);
    expect(poses[5].wobble).toBeGreaterThan(0);
    expect(poses.at(-1).wobble).toBeCloseTo(0, 2);
    expect(poses.every(({ lie }) => lie === 0)).toBe(true);
  });

  it('does not shake harder and harder while it scrapes along a wall', () => {
    let furthest = 0;
    for (let i = 0; i < 300; i++) {
      fall.hit({ x: 1.5, z: 0 }, NORTH);
      const [{ wobble }] = wait(dt);
      furthest = Math.max(furthest, Math.abs(wobble));
    }
    expect(furthest).toBeLessThan(0.3);
  });

  it('is knocked down by a rickshaw that rams its side, away from it', () => {
    expect(hit(8.5, TO_RIGHT, RICKSHAW.mass)).toBe('fall');
    expect(wait(1).at(-1).lie).toBe(1);
    fall.reset();
    expect(hit(8.5, TO_LEFT, RICKSHAW.mass)).toBe('fall');
    expect(wait(1).at(-1).lie).toBe(-1);
  });

  it('judges the side from where the bike faces', () => {
    // Driving west, a push to the north is one to the right.
    expect(hit(8.5, { x: 0, z: -1 }, RICKSHAW.mass, { yaw: Math.PI / 2 })).toBe('fall');
    expect(wait(1).at(-1).lie).toBe(1);
  });

  it('stands firmer against a hit from the front, but not against a wall at speed', () => {
    expect(hit(8.5, TO_RIGHT, RICKSHAW.mass)).toBe('fall');
    fall.reset();
    expect(hit(6, BACKWARDS, RICKSHAW.mass)).toBe('wobble');
    fall.reset();
    expect(hit(12, BACKWARDS, PARKED_SCOOTER.mass)).toBe('wobble');
    fall.reset();
    expect(hit(12, BACKWARDS, Infinity, { yaw: 0, tilt: 0.2 })).toBe('fall');
    expect(wait(1).at(-1).lie).toBe(1);
  });

  it('lies down without controls for 3 seconds, then stands', () => {
    const input = { throttle: 1, steer: 1, brake: 0 };
    hit(8, TO_RIGHT, RICKSHAW.mass);
    expect(fall.getControls(input)).toMatchObject({ throttle: 0, steer: 0 });
    const poses = wait(downTime - 0.1, 5);
    expect(fall.isDown()).toBe(true);
    expect(poses[60].slide).toBeGreaterThan(0);
    // It goes over and gets up without a jump.
    const steps = poses.slice(1).map(({ lie }, i) => Math.abs(lie - poses[i].lie));
    expect(Math.max(...steps)).toBeLessThan(0.1);
    wait(0.2);
    expect(fall.isDown()).toBe(false);
    expect(fall.getControls(input)).toBe(input);
    expect(fall.read(1)).toMatchObject({ slide: 0 });
    expect(fall.read(1).lie).toBeCloseTo(0);
  });

  it('cannot be knocked down again until 3 seconds after it stands', () => {
    hit(8, TO_RIGHT, RICKSHAW.mass);
    wait(1);
    expect(hit(14, TO_LEFT, RICKSHAW.mass)).toBe('none');
    wait(downTime + protectedTime - 1.1);
    expect(fall.isProtected()).toBe(true);
    expect(hit(14, TO_LEFT, RICKSHAW.mass)).toBe('none');
    wait(0.2);
    expect(fall.isProtected()).toBe(false);
    expect(hit(14, TO_LEFT, RICKSHAW.mass)).toBe('fall');
  });

  it('draws the lean of the turn, or the lying bike instead', () => {
    expect(getDrawnLean(-0.4, { lie: 0, wobble: 0.1 })).toBeCloseTo(-0.3);
    expect(getDrawnLean(-0.4, { lie: 1, wobble: 0.1 })).toBeCloseTo(lieAngle);
    expect(getDrawnLean(-0.4, { lie: -1, wobble: 0 })).toBeCloseTo(-lieAngle);
  });
});

describe('a bike that falls while driving', () => {
  it('slides to a stop close by, stands up there and drives on', async () => {
    const world = await createPhysicsWorld();
    const bike = createDriving(world, { x: 0, z: 0, yaw: 0 }, BIKE);
    const fall = createBikeFall();
    const run = (seconds) => {
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        bike.update(fall.getControls({ throttle: 1, steer: 0, brake: 0 }), dt);
        world.step();
        fall.update(bike.getState().speed, dt);
      }
      return bike.getState();
    };
    const before = run(4);
    expect(fall.hit({ x: 6, z: 0 }, before)).toBe('fall');
    const lying = run(downTime - 0.1);
    expect(lying.speed).toBeCloseTo(0, 2);
    expect(before.z - lying.z).toBeLessThan(21);
    expect(run(1).speed).toBeGreaterThan(3);
    world.free();
  });
});
