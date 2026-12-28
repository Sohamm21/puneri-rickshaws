import { describe, expect, it } from 'vitest';
import { createHandlebarShake } from '../client/rickshaw/handlebarShake.js';
import { createSuspension } from '../client/rickshaw/suspension.js';
import { PHYSICS, RICKSHAW } from '../shared/config.js';
import { easeBetween } from '../shared/math.js';

const dt = PHYSICS.timestep;
const { lift: LIFT, turn: TURN } = RICKSHAW.handlebarShake;
const kmh = (speed) => speed / 3.6;

// A narrow speed breaker across the road at z = 0.
const breaker = (x, z) => 0.07 * easeBetween(0.425, 0, Math.abs(z));
// A pothole at z = 0 with its middle `middle` metres to the right.
const holeAt =
  (middle, halfWidth = 0.7) =>
  (x, z) =>
    Math.abs(x - middle) < halfWidth
      ? 0.1 * Math.min(1, Math.max(0, (0.7 - Math.abs(z)) / 0.15))
      : 0;

// Drives north over something at z = 0. Returns the way of the bar from just before the front wheel
// gets there, one entry for each step.
function rideOver(ground, speed) {
  const shake = createHandlebarShake();
  const suspension = createSuspension({ ...ground, onHit: shake.hit });
  const ride = [];
  for (let time = 0; time < 12 / speed + 2; time += dt) {
    const state = { x: 0, y: 0, z: 3 - speed * time, yaw: 0, speed, steer: 0, tilt: 0 };
    suspension.update(state, [], dt);
    shake.update(suspension.getFrontWheelHeight(), dt);
    // Metres that the front wheel is beyond the middle.
    ride.push({ ...shake.read(1), beyond: RICKSHAW.wheelbase / 2 - state.z });
  }
  return ride;
}

const getPeak = (ride, key) => Math.max(...ride.map((bar) => Math.abs(bar[key])));
// The first clear move of the bar in one direction.
const getFirst = (ride, key, least) =>
  Math.sign(ride.find((bar) => Math.abs(bar[key]) > least)?.[key] ?? 0);

// How the bar moves in the second after the last wheel is over, and after that.
function getRest(ride, speed) {
  const clear = ride.findIndex(({ beyond }) => beyond > RICKSHAW.wheelbase + 0.7);
  expect(clear, `gets over it at ${speed}`).toBeGreaterThan(0);
  return ride.slice(clear + Math.round(1 / dt));
}

describe('handlebar shake', () => {
  it('is still on a level road', () => {
    const ride = rideOver({}, 10);
    expect(getPeak(ride, 'turn')).toBe(0);
    expect(getPeak(ride, 'lift')).toBeCloseTo(0, 5);
  });

  it('is kicked up by a speed breaker, then drops, and hardly turns', () => {
    const rides = [10, 25, 50].map((speed) =>
      rideOver({ getBreakerHeight: breaker }, kmh(speed))
    );
    const lifts = rides.map((ride) => getPeak(ride, 'lift'));
    for (const ride of rides) {
      expect(getFirst(ride, 'lift', 0.003)).toBe(1);
      expect(getPeak(ride, 'turn')).toBeLessThan(0.05);
    }
    // Slowly it is only a nod.
    for (const ride of rides.slice(1)) {
      expect(Math.min(...ride.map(({ lift }) => lift))).toBeLessThan(-0.004);
    }
    expect(lifts[1]).toBeGreaterThan(lifts[0] * 1.2);
    expect(lifts[2]).toBeGreaterThan(lifts[1] * 1.2);
  });

  it('drops into a pothole, then is kicked up at the far edge', () => {
    for (const speed of [10, 25, 50]) {
      const ride = rideOver({ getHoleDepth: holeAt(0) }, kmh(speed));
      const lifts = ride.map(({ lift }) => lift);
      expect(getFirst(ride, 'lift', 0.003)).toBe(-1);
      expect(Math.max(...lifts)).toBeGreaterThan(0.005);
      expect(lifts.indexOf(Math.max(...lifts))).toBeGreaterThan(
        lifts.findIndex((lift) => lift < -0.003)
      );
    }
  });

  it('is jerked towards the middle of a pothole that the front wheel hits off-centre', () => {
    // A hole with its middle to the right is hit with its left side.
    const [left, centre, right] = [0.5, 0, -0.5].map((middle) =>
      rideOver({ getHoleDepth: holeAt(middle) }, kmh(40))
    );
    expect(getFirst(left, 'turn', 0.02)).toBe(-1);
    expect(getFirst(right, 'turn', 0.02)).toBe(1);
    expect(getPeak(left, 'turn')).toBeGreaterThan(getPeak(centre, 'turn') * 2);
    expect(getPeak(right, 'turn')).toBeGreaterThan(getPeak(centre, 'turn') * 2);
  });

  it('only shudders when a back wheel alone is in the hole', () => {
    const hole = { getHoleDepth: holeAt(RICKSHAW.rearWheelX, 0.3) };
    const ride = rideOver(hole, kmh(50));
    expect(getPeak(ride, 'turn')).toBeGreaterThan(0);
    expect(getPeak(ride, 'turn')).toBeLessThan(0.04);
    expect(getPeak(ride, 'lift')).toBeLessThan(0.02);
  });

  it('is calm again within a second', () => {
    const grounds = [{ getBreakerHeight: breaker }, { getHoleDepth: holeAt(0.5) }];
    for (const ground of grounds) {
      for (const speed of [10, 25, 50]) {
        const rest = getRest(rideOver(ground, kmh(speed)), speed);
        expect(getPeak(rest, 'turn')).toBeLessThan(0.01);
        expect(getPeak(rest, 'lift')).toBeLessThan(0.002);
      }
    }
  });

  it('never goes too far, however many hits come together', () => {
    const shake = createHandlebarShake();
    for (let i = 0; i < 60; i++) {
      shake.hit({ hardness: 1, wheel: 'front', side: 1 });
      shake.update(0.1, dt);
      expect(Math.abs(shake.read(1).turn)).toBeLessThanOrEqual(TURN.most);
      expect(Math.abs(shake.read(1).lift)).toBeLessThanOrEqual(LIFT.most);
    }
  });

  it('is drawn between two steps, and still after a reset', () => {
    const shake = createHandlebarShake();
    shake.hit({ hardness: 1, wheel: 'front', side: 1 });
    shake.update(0, dt);
    expect(shake.read(0.5).turn).toBeCloseTo(shake.read(1).turn / 2);
    shake.reset();
    expect(shake.read(1)).toEqual({ lift: 0, turn: 0 });
  });
});
