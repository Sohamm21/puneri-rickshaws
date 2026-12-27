import { describe, expect, it } from 'vitest';
import {
  createStride,
  easeVelocity,
  slowDownFor,
  takeSteps,
  turnTowards
} from '../client/world/street/bodyMotion.js';

describe('how a body moves', () => {
  // Someone who has moved at `speed` for one second.
  function moveFor(speed) {
    const person = createStride(0);
    takeSteps(person, speed, 1);
    return person;
  }

  it('stands still, walks when slow and runs when fast', () => {
    expect(moveFor(0)).toEqual({ stride: 0, pace: 0, run: 0 });
    expect(moveFor(1.4).pace).toBeGreaterThan(0.8);
    expect(moveFor(1.4).run).toBe(0);
    expect(moveFor(2.9).run).toBe(1);
  });

  it('takes longer steps when running, so the legs do not whirl', () => {
    const metresPerStride = (speed) => speed / moveFor(speed).stride;
    expect(metresPerStride(2.9)).toBeGreaterThan(metresPerStride(1.4) * 1.3);
  });

  it('needs time to change speed', () => {
    const velocity = { across: 0, along: 0 };
    easeVelocity(velocity, { across: 3 }, 0.5);
    expect(velocity).toEqual({ across: 0.5, along: 0 });
    easeVelocity(velocity, { across: 0.6 }, 0.5);
    expect(velocity.across).toBeCloseTo(0.6);
  });

  it('slows down in time for where it has to stop', () => {
    expect(slowDownFor(5, 1.5, 8)).toBe(1.5);
    expect(slowDownFor(0.05, 1.5, 8)).toBeLessThan(1);
  });

  it('turns the shorter way round', () => {
    expect(turnTowards(3, -3, 6, 0.1)).toBeGreaterThan(3);
    expect(turnTowards(0.2, -0.2, 6, 0.1)).toBeLessThan(0.2);
  });
});
