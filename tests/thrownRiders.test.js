import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRide } from '../client/ride.js';
import { BIKE, PHYSICS } from '../shared/config.js';
import { startFall, updateFall } from '../shared/people/fallenPerson.js';
import { knockOut } from '../shared/people/shoveOut.js';
import { areTouching, isInside } from '../shared/street/footprint.js';

const dt = PHYSICS.timestep;
const AUTO = { yaw: 0, halfWidth: 0.65, halfLength: 1.3 };
const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop() {} }), set: () => true }
);
const BUMP = { lift: 0, pitch: 0, roll: 0, wheels: { front: 0, rear: 0 } };
let ride;

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  ride = createRide('bike', {
    surfaceHeightAt: () => 0,
    ground: { getHoleDepth: () => 0, getBreakerHeight: () => 0 },
    onHit() {},
    onEngineStarted() {},
    getGroundHeight: () => 0,
    getFreeWay: (place, direction, reach) => reach,
    onPassengerUp() {}
  });
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => ride.reset());

const getBones = (name) => {
  let bones = null;
  ride.thrown.group.traverseVisible((object) => {
    if (object.name === name) bones = object.skeleton.bones;
  });
  return bones?.filter(({ parent }) => !parent?.isBone) ?? null;
};

// A bike that stands still at the middle, facing -z, is knocked down to `side`. `velocity` is that of its riders, and
// `getBoxes(time)` says where vehicles are. Calls `look(time, joints, boxes)` for the rider in every frame.
function fallDown({ side = 1, velocity, getBoxes }, look) {
  const state = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, steer: 0, tilt: 0 };
  ride.fall.hit({ x: side * 6, z: 0 }, state);
  ride.thrown.throwOff(state, velocity, side);
  for (let i = 0; ride.fall.isDown(); i++) {
    ride.fall.update(0, dt);
    const pose = ride.fall.read(1);
    const boxes = getBoxes(i * dt);
    ride.draw(state, { bump: BUMP, bar: { turn: 0 }, pose }, dt);
    ride.thrown.update(state, pose, dt, boxes);
    const joints = getBones('returningRider')?.map(({ position }) => position.clone());
    if (joints) look(i * dt, joints, boxes);
  }
}

describe('people thrown off a bike', () => {
  it.each([8, 14])('never get into an auto that comes at them with %i m/s', (speed) => {
    let upright = 0;
    let deepest = 0;
    let wasOver = false;
    const getBoxes = (time) => [{ ...AUTO, x: 0, z: -2.4 + speed * time }];
    fallDown({ velocity: { x: 0, z: -8 }, getBoxes }, (time, joints, [auto]) => {
      const [hip] = joints;
      if (hip.y > 0.5 && time < 0.8) {
        upright++;
        const isOver = isInside(hip, auto);
        if (isOver) deepest = Math.max(deepest, auto.z + auto.halfLength - hip.z);
      }
      wasOver ||= ride.thrown.getPeopleOnRoad().some((person) => isInside(person, auto));
    });
    expect(upright).toBeGreaterThan(3);
    expect(deepest).toBeLessThan(0.15);
    // Once he lies there it goes over him.
    expect(wasOver).toBe(true);
  });

  it('are on the road for the wheels only while they lie there', () => {
    const lying = [];
    fallDown({ velocity: { x: 0, z: -8 }, getBoxes: () => [] }, (time) => {
      if (ride.thrown.getPeopleOnRoad().length > 0) lying.push(time);
    });
    expect(lying[0]).toBeGreaterThan(0.15);
    expect(lying.at(-1)).toBeLessThan(BIKE.fall.remount.lie.most + 0.05);
    expect(ride.thrown.getPeopleOnRoad()).toEqual([]);
  });

  it('walk round a vehicle that stands between them and the bike, without jumps', () => {
    const wall = { x: 1.4, z: -2.2, yaw: 0.2, halfWidth: 0.9, halfLength: 0.6 };
    let before = null;
    let fastest = 0;
    let inside = 0;
    let last = null;
    // It stops there once he lies behind it.
    const getBoxes = (time) => (time > 0.8 ? [wall] : []);
    fallDown({ velocity: { x: 0, z: -5 }, getBoxes }, (time, joints) => {
      const [hip] = joints;
      if (before) fastest = Math.max(fastest, hip.distanceTo(before) / dt);
      if (time > 1.7 && isInside(hip, wall)) inside++;
      before = hip;
      last = hip;
    });
    expect(inside).toBe(0);
    expect(fastest).toBeLessThan(14);
    expect(Math.hypot(last.x, last.z)).toBeLessThan(0.6);
  });

  it('are not led away by an auto that drives through their way back', () => {
    const yaw = 4.2;
    const getBoxes = (time) => [
      {
        ...AUTO,
        yaw,
        x: 0.9 - Math.sin(yaw) * 11 * (time - 1.7),
        z: -5.4 - Math.cos(yaw) * 11 * (time - 1.7)
      }
    ];
    let away = 0;
    fallDown({ velocity: { x: 0, z: -10 }, getBoxes }, (time, [hip]) => {
      if (time > 2.45) away = Math.max(away, Math.hypot(hip.x, hip.z));
    });
    expect(away).toBeLessThan(1.5);
  });

  it('get up beside a vehicle that stopped on top of them', () => {
    const covers = { ...AUTO, x: 0, z: -3 };
    let inside = 0;
    const getBoxes = (time) => (time > 0.7 ? [covers] : []);
    fallDown({ velocity: { x: 0, z: -7 }, getBoxes }, (time, [hip]) => {
      if (time > 1.8 && isInside(hip, covers)) inside++;
    });
    expect(inside).toBe(0);
  });
});

describe('somebody upright whom a vehicle runs into', () => {
  const getFootprint = ({ x, z }) => ({ x, z, yaw: 0, halfWidth: 0.3, halfLength: 0.3 });
  const start = () => ({
    x: 0,
    z: 0,
    fall: startFall({ velocity: { x: 0, z: 6 }, yaw: 0, pose: 0.2 })
  });

  it('is taken along by it and then stays behind on the road', () => {
    const person = start();
    const auto = { ...AUTO, x: 0, z: 1.6 };
    for (let i = 0; i < 15; i++) {
      const { x, z } = updateFall(person.fall, dt);
      person.x += x;
      person.z += z;
      auto.z -= 12 * dt;
      knockOut(person, [auto], { getFootprint }, dt);
      expect(
        areTouching(getFootprint(person), { ...auto, halfLength: 1.29, halfWidth: 0.64 })
      ).toBe(false);
    }
    expect(person.fall.push.z).toBeLessThan(-5);
    for (let time = 0; time < 2; time += dt) updateFall(person.fall, dt);
    expect(updateFall(person.fall, dt)).toEqual({ x: 0, z: 0 });
  });

  it('is not shoved into a wall', () => {
    const person = start();
    const auto = { ...AUTO, x: 0, z: 1.5 };
    const hasRoom = ({ z }) => z > -0.5;
    knockOut(person, [auto], { getFootprint, hasRoom }, dt);
    expect(person.z).toBe(0);
    expect(person.x).not.toBe(0);
  });
});
