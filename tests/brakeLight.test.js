import { describe, expect, it } from 'vitest';
import { getHaloStrength } from '../client/world/tailGlow.js';
import { createBrakeLight, isBrakePressed } from '../shared/traffic/brakeLight.js';

const dt = 1 / 60;

// Drives with the speed that `getSpeed` gives for each second, and returns whether the light was on.
function drive(getSpeed, seconds) {
  const readLight = createBrakeLight();
  return Array.from({ length: seconds / dt }, (_, i) => readLight(getSpeed(i * dt), dt));
}

describe('a brake light', () => {
  it('stays off at a steady speed, while speeding up and with small corrections', () => {
    expect(drive(() => 8, 3)).not.toContain(true);
    expect(drive((time) => 2 + time * 2, 3)).not.toContain(true);
    expect(drive((time) => 8 + 0.05 * Math.sin(time * 9), 5)).not.toContain(true);
  });

  it('comes on soon after somebody brakes, and stays on while they stand', () => {
    const isOn = drive((time) => Math.max(0, 8 - Math.max(0, time - 1) * 3), 6);
    expect(isOn.slice(0, 60)).not.toContain(true);
    expect(isOn.slice(75)).not.toContain(false);
  });

  it('goes off after they drive on, without flickering', () => {
    const isOn = drive((time) => (time < 1 ? 0 : (time - 1) * 2), 4);
    const changes = isOn.filter((now, i) => i > 0 && now !== isOn[i - 1]);
    expect(isOn[0]).toBe(true);
    expect(isOn.at(-1)).toBe(false);
    expect(changes).toHaveLength(1);
  });
});

describe('the brake pedal', () => {
  const press = (controls, speed) =>
    isBrakePressed({ throttle: 0, brake: 0, steer: 0, ...controls }, speed);

  it('counts while driving forward, and the handbrake while standing too', () => {
    expect(press({ throttle: -1 }, 9)).toBe(true);
    expect(press({ brake: 1 }, 9)).toBe(true);
    expect(press({ brake: 1 }, 0)).toBe(true);
  });

  it('does not count for rolling, speeding up, going back or lying on the road', () => {
    expect(press({}, 9)).toBe(false);
    expect(press({}, 0)).toBe(false);
    expect(press({ throttle: 1 }, 9)).toBe(false);
    expect(press({ throttle: -1 }, -3)).toBe(false);
    expect(press({ brake: 1, isSliding: true }, 9)).toBe(false);
  });
});

describe('the shine round a tail lamp', () => {
  it('is there by day only while braking, and stronger at night', () => {
    expect(getHaloStrength(0, false)).toBe(0);
    expect(getHaloStrength(0, true)).toBeGreaterThan(0);
    expect(getHaloStrength(1, true)).toBeGreaterThan(getHaloStrength(0, true));
    expect(getHaloStrength(1, true)).toBeGreaterThan(2 * getHaloStrength(1, false));
  });
});
