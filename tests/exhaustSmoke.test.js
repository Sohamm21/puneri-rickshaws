import { describe, expect, it } from 'vitest';
import { createExhaustSmoke } from '../client/rickshaw/exhaustSmoke.js';
import { EXHAUST, RICKSHAW } from '../shared/config.js';
import { createRandom } from '../shared/random.js';

const FRAME = 1 / 60;

// Drives north for a while, gaining `acceleration` metres per second every second.
function drive(smoke, { from = 0, acceleration, seconds }) {
  let speed = from;
  let z = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    speed += acceleration * FRAME;
    z -= speed * FRAME;
    smoke.update({ x: 0, y: 0, z, yaw: 0, speed }, FRAME);
  }
  return z;
}

describe('exhaust smoke', () => {
  const create = () => createExhaustSmoke(createRandom(3));

  it('comes out behind the rickshaw when it accelerates', () => {
    const smoke = create();
    const z = drive(smoke, { acceleration: RICKSHAW.acceleration, seconds: 1 });
    expect(smoke.puffs.length).toBeGreaterThan(8);
    for (const puff of smoke.puffs) expect(puff.z).toBeGreaterThan(z + 1);
  });

  it('comes out of a standing rickshaw whose engine is being started', () => {
    const smoke = create();
    const parked = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
    for (let i = 0; i < 30; i++) smoke.update(parked, FRAME, 0.8);
    expect(smoke.puffs.length).toBeGreaterThan(5);
  });

  it('is thinner when accelerating gently', () => {
    const [hard, gentle] = [create(), create()];
    drive(hard, { acceleration: RICKSHAW.acceleration, seconds: 1 });
    drive(gentle, { acceleration: RICKSHAW.acceleration * 0.4, seconds: 1 });
    expect(gentle.puffs.length).toBeLessThan(hard.puffs.length);
  });

  it('stops when standing, cruising or braking, and clears away', () => {
    for (const [from, acceleration] of [
      [0, 0],
      [RICKSHAW.maxSpeed, 0],
      [RICKSHAW.maxSpeed, -5]
    ]) {
      const smoke = create();
      drive(smoke, { from, acceleration, seconds: 2 });
      expect(smoke.puffs).toHaveLength(0);
    }
    const smoke = create();
    drive(smoke, { acceleration: RICKSHAW.acceleration, seconds: 1 });
    drive(smoke, { from: 6, acceleration: 0, seconds: 3 });
    expect(smoke.puffs).toHaveLength(0);
  });

  it('never makes more puffs than can be drawn', () => {
    const smoke = create();
    drive(smoke, { acceleration: RICKSHAW.acceleration * 3, seconds: 5 });
    expect(smoke.puffs.length).toBeLessThanOrEqual(EXHAUST.maxPuffs);
  });
});
