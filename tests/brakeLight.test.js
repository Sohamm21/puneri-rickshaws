import { describe, expect, it } from 'vitest';
import { createBrakeLight } from '../shared/traffic/brakeLight.js';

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
