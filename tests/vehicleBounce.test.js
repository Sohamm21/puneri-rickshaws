import { describe, expect, it } from 'vitest';
import { createVehicleBounce } from '../client/world/traffic/vehicleBounce.js';

const CAR = { kind: 'car', halfWidth: 0.83, halfLength: 1.92 };
const SCOOTER = { kind: 'scooter', halfWidth: 0.36, halfLength: 0.9 };
// A hole under the right wheels only.
const getHoleDepth = (x, z) => (x > 0.3 && Math.abs(z) < 0.7 ? 0.12 : 0);

// Drives north past the hole and records the furthest it dips, rocks and tips.
function drivePast(vehicle, x) {
  const update = createVehicleBounce(getHoleDepth);
  const most = { height: 0, pitch: 0, roll: 0 };
  let last;
  for (let z = 6; z > -30; z -= 8 / 60) {
    last = { ...update({ x, z, yaw: 0 }, vehicle, 1 / 60) };
    for (const axis of Object.keys(most)) {
      most[axis] = Math.max(most[axis], Math.abs(last[axis]));
    }
  }
  return { most, last };
}

describe('traffic going through a pothole', () => {
  it('rocks a car, which then settles', () => {
    const { most, last } = drivePast(CAR, 0);
    expect(most.height).toBeGreaterThan(0.01);
    expect(most.pitch).toBeGreaterThan(0.01);
    expect(most.roll).toBeGreaterThan(0.02);
    for (const value of Object.values(last)) expect(value).toBeCloseTo(0, 3);
  });

  it('pitches a scooter without tipping it sideways', () => {
    const { most } = drivePast(SCOOTER, 0.6);
    expect(most.pitch).toBeGreaterThan(0.02);
    expect(most.roll).toBe(0);
  });

  it('leaves vehicles that pass beside it alone', () => {
    expect(drivePast(CAR, -2).most).toEqual({ height: 0, pitch: 0, roll: 0 });
  });
});
