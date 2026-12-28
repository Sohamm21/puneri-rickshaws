import { describe, expect, it, vi } from 'vitest';
import { createMoveSender } from '../client/network/moveSender.js';
import { createMoveTimeline } from '../client/network/moveTimeline.js';
import { MOVES, RIVALS } from '../shared/config.js';

const SPEED = 10;
// Somebody who drives straight along -z, by a clock that runs 100 seconds ahead of ours.
const at = (time, extra) => ({
  time: time + 100,
  ...{ x: 0, y: 0, z: -SPEED * time, yaw: 0, speed: SPEED, steer: 0, tilt: 0 },
  ...extra
});
const DELAY = 0.08;

describe('smooth rivals', () => {
  it('moves evenly although positions arrive unevenly', () => {
    const { add, read } = createMoveTimeline();
    const arrivals = Array.from({ length: 60 }, (_, i) => ({
      state: at(i * 0.05),
      now: i * 0.05 + DELAY + (i % 3) * 0.02
    }));
    let last = null;
    for (let now = 0; now < 3; now += 1 / 60) {
      while (arrivals[0]?.now <= now) {
        const { state, now: arrival } = arrivals.shift();
        add(state, arrival);
      }
      const shown = read(now);
      if (last && now > 1) {
        const step = last.z - shown.z;
        expect(step).toBeGreaterThan((SPEED / 60) * 0.7);
        expect(step).toBeLessThan((SPEED / 60) * 1.3);
      }
      last = shown;
    }
    // As far behind as it is meant to be.
    expect(3 * SPEED + last.z).toBeLessThan((DELAY + RIVALS.showDelay + 0.06) * SPEED);
  });

  it('turns the short way round', () => {
    const { add, read } = createMoveTimeline();
    add(at(0, { yaw: 3.1 }), 0);
    add(at(0.1, { yaw: -3.1 }), 0.1);
    expect(Math.abs(read(RIVALS.showDelay + 0.05).yaw)).toBeCloseTo(Math.PI, 1);
  });

  it('rolls on for a moment only, then stands still', () => {
    const { add, read } = createMoveTimeline();
    expect(read(0)).toBeNull();
    add(at(0), 0);
    const stopped = read(20);
    expect(stopped.speed).toBe(0);
    expect(stopped.z).toBeCloseTo(-SPEED * RIVALS.rollOnTime);
  });

  it('jumps after a long silence, a reload or being put back', () => {
    const { add, read } = createMoveTimeline();
    add(at(0), 0);
    add(at(5), 5);
    expect(read(5).z).toBe(-50);
    // The clock of a reloaded page starts again.
    add({ ...at(5.5), time: 1 }, 5.5);
    expect(read(5.5).z).toBe(-55);
    add({ ...at(20), time: 1.05 }, 5.55);
    expect(read(5.5 + RIVALS.showDelay + 0.01).z).toBe(-200);
  });
});

describe('sending moves', () => {
  it('keeps to its pace at any frame rate', () => {
    for (const frameRate of [30, 60, 144]) {
      const send = vi.fn();
      const move = createMoveSender(send);
      for (let i = 0; i < frameRate * 10; i++) move(at(0), 7 + i / frameRate);
      expect(send.mock.calls.length).toBeGreaterThan(10 * MOVES.perSecond * 0.95);
      expect(send.mock.calls.length).toBeLessThanOrEqual(10 * MOVES.perSecond + 1);
    }
  });
});
