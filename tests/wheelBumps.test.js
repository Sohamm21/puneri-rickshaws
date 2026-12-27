import { describe, expect, it } from 'vitest';
import { createWheelBumps } from '../client/rickshaw/wheelBumps.js';
import { RICKSHAW } from '../shared/config.js';

const lyingAt = (x, z) => ({ x, z, direction: { x: 1, z: 0 } });

// Drives north from z = 5 to z = -15 and records how the rickshaw moves.
function driveOver(bodies, { speed = 8, frame = 1 / 60 } = {}) {
  let bumps = 0;
  const update = createWheelBumps(() => bumps++);
  const result = { lift: 0, noseUp: 0, noseDown: 0, roll: 0 };
  let last;
  for (let z = 5; z > -15; z -= speed * frame) {
    last = update({ x: 0, z, yaw: 0 }, bodies, frame);
    result.lift = Math.max(result.lift, last.lift);
    result.noseUp = Math.max(result.noseUp, last.pitch);
    result.noseDown = Math.min(result.noseDown, last.pitch);
    if (Math.abs(last.roll) > Math.abs(result.roll)) result.roll = last.roll;
  }
  return { ...result, last, bumps };
}

describe('driving over someone lying on the road', () => {
  it('lifts the front, then the back, and settles again', () => {
    const { lift, noseUp, noseDown, last, bumps } = driveOver([lyingAt(0, 0)]);
    expect(lift).toBeGreaterThan(0.05);
    expect(noseUp).toBeGreaterThan(0.04);
    expect(noseDown).toBeLessThan(-0.04);
    expect(last).toEqual({ lift: 0, pitch: 0, roll: 0 });
    expect(bumps).toBe(3);
  });

  it('rocks to one side when only one back wheel goes over them', () => {
    const { roll } = driveOver([lyingAt(1.2, 0)]);
    expect(roll).toBeGreaterThan(0.08);
  });

  it('is felt at full speed on a slow phone too', () => {
    const slowPhone = { speed: RICKSHAW.maxSpeed, frame: 1 / 25 };
    expect(driveOver([lyingAt(0, 0)], slowPhone).bumps).toBe(3);
  });

  it('does nothing when passing beside them', () => {
    const { lift, bumps } = driveOver([lyingAt(3, 0)]);
    expect(lift).toBe(0);
    expect(bumps).toBe(0);
  });
});
