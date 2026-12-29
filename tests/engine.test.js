import { describe, expect, it } from 'vitest';
import { createEngine } from '../client/rickshaw/engine.js';
import { BIKE, ENGINE, RICKSHAW } from '../shared/config.js';

const FRAME = 1 / 60;
const PULL = { throttle: 1, brake: 0 };
const COAST = { throttle: 0, brake: 0 };

// Changes speed evenly and returns the engine at every frame.
function drive(engine, { from, to, seconds, controls }) {
  const frames = Math.round(seconds / FRAME);
  return Array.from({ length: frames }, (_, i) =>
    engine.update(from + ((to - from) * (i + 1)) / frames, controls, FRAME)
  );
}

describe('engine', () => {
  it('idles when standing still', () => {
    const [last] = drive(createEngine(), {
      from: 0,
      to: 0,
      seconds: 1,
      controls: COAST
    }).slice(-1);
    expect(last.revs).toBeCloseTo(ENGINE.idleRevs);
    expect(last.load).toBeCloseTo(0);
  });

  it('revs up while accelerating and drops at every gear change', () => {
    const run = drive(createEngine(), {
      from: 0,
      to: RICKSHAW.maxSpeed,
      seconds: RICKSHAW.maxSpeed / RICKSHAW.acceleration,
      controls: PULL
    });
    const isFalling = run.map(({ revs }, i) => i > 0 && revs < run[i - 1].revs);
    const drops = isFalling.filter((falls, i) => falls && !isFalling[i - 1]).length;
    expect(drops).toBe(ENGINE.gearTopSpeeds.length - 1);
    expect(Math.max(...run.map(({ revs }) => revs))).toBeGreaterThan(
      ENGINE.topRevs * 0.75
    );
    for (const { revs } of run) expect(revs).toBeLessThanOrEqual(ENGINE.topRevs);
  });

  it.each([
    ['auto', RICKSHAW, ENGINE],
    ['bike', BIKE, BIKE.engine]
  ])('eases off on the slow climb to the top speed of the %s', (_, vehicle, numbers) => {
    const engine = createEngine(vehicle, numbers);
    const { usualSpeed, maxSpeed } = vehicle;
    const hold = (speed) =>
      drive(engine, { from: speed, to: speed, seconds: 2, controls: PULL }).at(-1);
    const [usual, halfway, fastest] = [
      usualSpeed,
      (usualSpeed + maxSpeed) / 2,
      maxSpeed
    ].map(hold);
    expect(usual.load).toBeCloseTo(1);
    expect(halfway.load).toBeLessThan(0.85);
    expect(fastest.load).toBeCloseTo(numbers.cruiseLoad);
    expect(halfway.revs).toBeGreaterThan(usual.revs);
    expect(fastest.revs).toBeGreaterThan(halfway.revs);
    expect(fastest.revs).toBeLessThan(numbers.topRevs * 0.97);
  });

  it('settles back to idle after letting go and slowing down', () => {
    const engine = createEngine();
    const pulling = drive(engine, { from: 8, to: 12, seconds: 1, controls: PULL }).at(-1);
    const slowing = drive(engine, { from: 12, to: 6, seconds: 2, controls: COAST }).at(
      -1
    );
    expect(slowing.revs).toBeLessThan(pulling.revs);
    expect(slowing.load).toBeLessThan(0.05);
    const standing = drive(engine, { from: 6, to: 0, seconds: 3, controls: COAST }).at(
      -1
    );
    expect(standing.revs).toBeLessThan(ENGINE.idleRevs * 1.1);
  });

  it('does not hunt between gears at a steady speed', () => {
    const engine = createEngine();
    for (const speed of [3, 6, 9, 12]) {
      drive(engine, { from: speed, to: speed, seconds: 1, controls: PULL });
      const steady = drive(engine, {
        from: speed,
        to: speed,
        seconds: 2,
        controls: PULL
      });
      const revs = steady.map((state) => state.revs);
      expect(Math.max(...revs) - Math.min(...revs)).toBeLessThan(100);
    }
  });
});
