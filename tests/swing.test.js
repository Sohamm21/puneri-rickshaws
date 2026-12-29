import { describe, expect, it } from 'vitest';
import { createSwing } from '../client/rickshaw/swing.js';

const OPTIONS = { length: 0.2, damping: 2.2, most: 0.4 };

// The angles after some seconds of the same forces.
function run(swing, forces, seconds, dt = 1 / 60) {
  let angles;
  for (let time = 0; time < seconds; time += dt) angles = swing.update(forces, dt);
  return angles;
}

describe('a card on strings', () => {
  it('swings to the front while braking and comes to rest afterwards', () => {
    const swing = createSwing(OPTIONS);
    expect(run(swing, { braking: 3, cornering: 0 }, 0.2).forward).toBeGreaterThan(0.1);
    const { forward, sideways } = run(swing, { braking: 0, cornering: 0 }, 6);
    expect(Math.abs(forward)).toBeLessThan(0.01);
    expect(sideways).toBe(0);
  });

  it('never turns further than allowed, also on a slow computer', () => {
    const swing = createSwing(OPTIONS);
    for (const cornering of [30, -30]) {
      const angles = run(swing, { braking: 0, cornering }, 3, 0.2);
      expect(Math.abs(angles.sideways)).toBeLessThanOrEqual(OPTIONS.most);
    }
  });
});
