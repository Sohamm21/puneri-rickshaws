import { describe, expect, it } from 'vitest';
import { ACCIDENT, RICKSHAW, TRAFFIC } from '../shared/config.js';
import { judgeImpact } from '../shared/traffic/impact.js';

const RICKSHAW_SIZE = {
  halfWidth: RICKSHAW.halfWidth,
  halfLength: RICKSHAW.halfLength
};
const BACK = { x: 0, z: 1 };

// The rickshaw drives north, towards -z, into the back of a vehicle that is `beside` metres to
// its right.
function hitFromBehind(kind, rickshawSpeed, vehicleSpeed, beside = 0) {
  const { halfWidth, halfLength } = TRAFFIC.kinds[kind];
  const rickshaw = {
    x: 0,
    z: 0,
    yaw: 0,
    ...RICKSHAW_SIZE,
    velocity: { x: 0, z: -rickshawSpeed }
  };
  const vehicle = {
    kind,
    x: beside,
    z: -halfLength - RICKSHAW.halfLength,
    yaw: 0,
    halfWidth,
    halfLength,
    velocity: { x: 0, z: -vehicleSpeed }
  };
  return judgeImpact(rickshaw, vehicle, BACK);
}

describe('judging a touch between a rickshaw and a vehicle', () => {
  it('makes nothing of a light touch, however fast both of them go', () => {
    for (const kind of Object.keys(TRAFFIC.kinds)) {
      const least = ACCIDENT.leastClosing[kind];
      expect(hitFromBehind(kind, 12, 12 - least + 0.1)).toBeNull();
      expect(hitFromBehind(kind, 12, 12 - least - 0.1)).not.toBeNull();
    }
  });

  it('makes nothing of scraping past the side of a vehicle at full speed', () => {
    const { halfWidth, halfLength } = TRAFFIC.kinds.car;
    const velocity = { x: 1, z: -14 };
    const rickshaw = { x: 0, z: 0, yaw: 0, ...RICKSHAW_SIZE, velocity };
    const car = { kind: 'car', x: 1.4, z: 0, yaw: 0, halfWidth, halfLength };
    const impact = judgeImpact(
      rickshaw,
      { ...car, velocity: { x: 0, z: -5 } },
      { x: -1, z: 0 }
    );
    expect(impact).toBeNull();
  });

  it('is harder the faster they come together', () => {
    const [light, hard] = [10, 14].map((speed) => hitFromBehind('car', speed, 5));
    expect(hard.hardness).toBeGreaterThan(light.hardness * 1.5);
    expect(hitFromBehind('bus', 14, -14).hardness).toBe(1);
  });

  it('costs the rickshaw more speed the heavier the vehicle is', () => {
    const losses = ['scooter', 'car', 'bus'].map(
      (kind) => hitFromBehind(kind, 14, 7).rickshaw.push.z
    );
    expect(losses[0]).toBeGreaterThan(1.5);
    expect(losses[0]).toBeLessThan(3);
    expect(losses[1]).toBeGreaterThan(losses[0] * 1.8);
    expect(losses[2]).toBeGreaterThan(losses[1]);
    // It never bounces back faster than a nudge.
    expect(14 - losses[2]).toBeGreaterThan(-RICKSHAW.maxKnock);
  });

  it('shoves a car a little and a bus hardly at all', () => {
    const [car, bus] = ['car', 'bus'].map((kind) =>
      Math.abs(hitFromBehind(kind, 14, 0).vehicle.push.z)
    );
    expect(car).toBeGreaterThan(3);
    expect(car).toBeLessThan(6);
    expect(bus).toBeLessThan(1);
  });

  it('never gives a rickshaw that is hit more than a small knock', () => {
    for (const kind of Object.keys(TRAFFIC.kinds)) {
      const { x, z } = hitFromBehind(kind, 0, -10).rickshaw.push;
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(RICKSHAW.maxKnock);
    }
  });

  it('knows who drove into whom', () => {
    expect(hitFromBehind('car', 12, 5).isRickshawAtFault).toBe(true);
    expect(hitFromBehind('car', 0, -8).isRickshawAtFault).toBe(false);
  });

  it('turns both of them when they hit off the middle', () => {
    const straight = hitFromBehind('car', 14, 5);
    expect(straight.vehicle.turn).toBeCloseTo(0);
    expect(straight.rickshaw.turn).toBeCloseTo(0);
    // The front right corner of the rickshaw is held back, so it swings to the right.
    const offset = hitFromBehind('car', 14, 5, 0.9);
    expect(offset.rickshaw.turn).toBeLessThan(-0.05);
    expect(offset.rickshaw.turn).toBeGreaterThanOrEqual(-ACCIDENT.rickshaw.hardestTurn);
    // The back left corner of the car is pushed on, so that swings to the right too.
    expect(offset.vehicle.turn).toBeLessThan(-0.05);
  });
});
