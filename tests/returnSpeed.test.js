import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRide } from '../client/ride.js';
import { BIKE, PHYSICS } from '../shared/config.js';

const dt = PHYSICS.timestep;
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

function getHip() {
  let hip = null;
  ride.thrown.group.traverseVisible((object) => {
    if (object.name === 'returningRider')
      hip = object.skeleton.bones.find(({ parent }) => !parent?.isBone).position.clone();
  });
  return hip;
}

// A bike that drives towards -z at `speed` gets `change` { x, z } from a hit and slides to a stop. Returns the fastest
// that its rider goes on his feet, over a tenth of a second, in metres a second.
function getFastestWalk(speed, change) {
  const { thrown, remount, sliding } = BIKE.fall;
  const state = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, steer: 0, tilt: 0 };
  const move = { x: change.x, z: change.z - speed };
  const side = Math.sign(change.x) || 1;
  ride.fall.hit({ x: side * 7, z: 0 }, state);
  ride.thrown.throwOff(
    state,
    {
      x: change.x * thrown.hitShare,
      z: change.z * thrown.hitShare - speed * thrown.speedShare
    },
    side,
    { ...move }
  );
  const places = [];
  let fastest = 0;
  for (let i = 0; ride.fall.isDown(); i++) {
    const rate = Math.hypot(move.x, move.z);
    const left = rate && Math.max(0, 1 - (sliding.slowing * dt) / rate);
    move.x *= left;
    move.z *= left;
    state.x += move.x * dt;
    state.z += move.z * dt;
    ride.fall.update(0, dt);
    const pose = ride.fall.read(1);
    ride.draw(state, { bump: BUMP, bar: { turn: 0 }, pose }, dt);
    ride.thrown.update(state, pose, dt, []);
    const hip = getHip();
    if (!hip) continue;
    places.push(hip);
    const time = i * dt;
    const before = places.at(-1 - Math.round(0.1 / dt));
    if (before && time > remount.lie.most + 0.55 && time < remount.arriveAt)
      fastest = Math.max(fastest, Math.hypot(hip.x - before.x, hip.z - before.z) / 0.1);
  }
  return fastest;
}

describe('the rider on his way back to the bike', () => {
  it.each([
    ['falls while it stands', 0, { x: 6, z: 0 }],
    ['is hit in the side at 30 km/h', 8, { x: 6, z: 0 }],
    ['is hit from behind at 40 km/h', 11, { x: 1, z: -7 }],
    ['runs into a wall at 50 km/h', 14, { x: 0, z: 14 }],
    ['meets somebody head-on at 60 km/h', 17, { x: 3, z: 20 }]
  ])('never runs faster than a person would when it %s', (_, speed, change) => {
    const fastest = getFastestWalk(speed, change);
    if (process.env.SHOW) process.stderr.write(`${_}: ${fastest.toFixed(1)} m/s\n`);
    expect(fastest).toBeLessThan(4);
  });
});
