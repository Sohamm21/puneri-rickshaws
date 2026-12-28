import { describe, expect, it } from 'vitest';
import { STREET } from '../shared/config.js';
import { CAR_FOOTPRINT, parkCars } from '../shared/street/carParking.js';
import { areTouching } from '../shared/street/footprint.js';
import { createRandom } from '../shared/random.js';

// A straight road heading north, with the row along its right-hand side.
function parkRow(options) {
  return parkCars({
    placeAt: (along, offset) => ({ x: offset, z: -along, yaw: 0 }),
    from: 0,
    to: 600,
    offset: 5.45,
    isFree: () => true,
    random: createRandom(7),
    allowsKerbClimbing: true,
    ...options
  });
}

describe('parked cars', () => {
  const cars = parkRow();

  it('never stand inside each other', () => {
    cars.forEach((car, i) => {
      const others = cars.slice(i + 1);
      expect(others.some((other) => areTouching(car, other, CAR_FOOTPRINT))).toBe(false);
    });
  });

  it('are parked badly: crooked, facing both ways and with uneven gaps', () => {
    const wrongWay = cars.filter(({ yaw }) => Math.cos(yaw) < 0);
    expect(wrongWay.length).toBeGreaterThan(5);
    expect(wrongWay.length).toBeLessThan(cars.length / 2);
    expect(
      cars.filter(({ yaw }) => Math.abs(Math.sin(yaw)) > 0.1).length
    ).toBeGreaterThan(5);
    const gaps = cars.slice(1).map(({ distance }, i) => distance - cars[i].distance);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(1.5);
  });

  it('climb the kerb on the side away from the road', () => {
    const climbing = cars.filter(({ kerbSide }) => kerbSide !== 0);
    expect(climbing.length).toBeGreaterThan(5);
    for (const { x, yaw, kerbSide } of climbing) {
      expect(Math.sign(Math.cos(yaw)) * kerbSide).toBe(1);
      expect(x + CAR_FOOTPRINT.halfWidth).toBeGreaterThan(STREET.roadHalfWidth);
    }
  });

  it('stay level where there is no kerb', () => {
    const row = parkRow({ allowsKerbClimbing: false });
    expect(row.every(({ kerbSide }) => kerbSide === 0)).toBe(true);
  });
});
