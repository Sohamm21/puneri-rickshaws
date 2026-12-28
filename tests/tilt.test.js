import { describe, expect, it } from 'vitest';
import { createTilt, getTippingAcceleration } from '../client/rickshaw/tilt.js';
import { PHYSICS, RICKSHAW } from '../shared/config.js';

const dt = PHYSICS.timestep;
const raise = (metres) =>
  RICKSHAW.loads.map((load) => ({ ...load, height: load.height + metres }));

// How far over it is after being thrown outwards for some seconds.
function lean(tilt, acceleration, seconds) {
  for (let time = 0; time < seconds; time += dt) tilt.update(acceleration, dt);
  return tilt.get();
}

describe('going up on two wheels', () => {
  it('starts where the overturning moment beats the weight', () => {
    // An auto with one centre of mass, half a metre high and 1.3 m behind the front axle.
    const loads = [{ mass: 450, height: 0.5, back: 1.3 }];
    const { wheelbase, rearWheelX } = RICKSHAW;
    const acrossLine = wheelbase / Math.hypot(wheelbase, rearWheelX);
    const inside = ((rearWheelX * 1.3) / wheelbase) * acrossLine;
    const threshold = (9.81 * inside) / (0.5 * acrossLine);
    expect(getTippingAcceleration(loads)).toBeCloseTo(threshold);
    expect(lean(createTilt(loads), threshold * 0.99, 3)).toBe(0);
    expect(lean(createTilt(loads), threshold * 1.05, 3)).toBeGreaterThan(0.001);
  });

  it('is about as easy as with a real auto', () => {
    const share = getTippingAcceleration() / -PHYSICS.gravity;
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(0.75);
  });

  it('starts earlier with the weight higher up', () => {
    expect(getTippingAcceleration(raise(0.2))).toBeLessThan(
      getTippingAcceleration() * 0.8
    );
    const push = getTippingAcceleration() * 0.95;
    expect(lean(createTilt(), push, 2)).toBe(0);
    expect(lean(createTilt(raise(0.2)), push, 2)).toBeGreaterThan(0.02);
  });

  it('ends by gravity alone, faster and faster like anything that falls', () => {
    const tilt = createTilt();
    const highest = lean(tilt, 8, 2);
    expect(highest).toBeGreaterThan(0.05);
    const first = highest - lean(tilt, 0, 0.05);
    const before = tilt.get();
    expect(before - lean(tilt, 0, 0.05)).toBeGreaterThan(first);
    expect(lean(tilt, 0, 0.6)).toBe(0);
  });

  it('is the same to both sides', () => {
    expect(lean(createTilt(), -8, 1)).toBeCloseTo(-lean(createTilt(), 8, 1));
  });

  it('never goes over, even when thrown much harder than any turn does', () => {
    expect(lean(createTilt(), 30, 5)).toBeLessThan(0.35);
  });
});
