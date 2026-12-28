import { describe, expect, it } from 'vitest';
import { STREET } from '../shared/config.js';
import { areTouching } from '../shared/street/footprint.js';
import { parkScooters, SCOOTER_FOOTPRINT } from '../shared/street/scooterParking.js';
import { createRandom } from '../shared/random.js';

// A straight road heading north, with the row along its right-hand side.
function parkRow(options) {
  return parkScooters({
    placeAt: (along, offset) => ({ x: offset, z: -along, yaw: 0 }),
    from: 0,
    to: 200,
    offset: 5.45,
    isFree: () => true,
    random: createRandom(7),
    allowsDoubleParking: true,
    ...options
  });
}

describe('parked scooters', () => {
  const scooters = parkRow();

  it('never stand inside each other', () => {
    scooters.forEach((scooter, i) => {
      const others = scooters.slice(i + 1);
      expect(others.some((other) => areTouching(scooter, other, SCOOTER_FOOTPRINT))).toBe(
        false
      );
    });
  });

  it('are parked badly: at many angles, facing both ways', () => {
    const facings = scooters.map(({ yaw }) => -Math.sin(yaw));
    expect(facings.filter((facing) => facing > 0.3).length).toBeGreaterThan(50);
    expect(facings.filter((facing) => facing < -0.3).length).toBeGreaterThan(5);
    const angles = scooters.map(({ yaw }) => Math.round(yaw * 10));
    expect(new Set(angles).size).toBeGreaterThan(12);
  });

  it('sometimes block the road, but leave the driving lanes open', () => {
    const offsets = scooters.map(({ x }) => x);
    expect(offsets.some((offset) => offset < STREET.drivingHalfWidth)).toBe(true);
    expect(Math.min(...offsets)).toBeGreaterThan(4);
  });

  it('keep out of places where parking is not allowed', () => {
    const row = parkRow({ isFree: (place, along) => along < 50 || along > 90 });
    expect(row.length).toBeGreaterThan(50);
    expect(row.some(({ distance }) => distance >= 50 && distance <= 90)).toBe(false);
  });
});
