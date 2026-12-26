import { describe, expect, it, vi } from 'vitest';
import { createFixedTimestep } from '../client/fixedTimestep.js';

describe('fixed timestep', () => {
  function countSteps(framesPerSecond) {
    const step = vi.fn();
    const advance = createFixedTimestep({ timestep: 1 / 60, maxFrameTime: 0.1, step });
    for (let i = 0; i < framesPerSecond; i++) advance(1 / framesPerSecond);
    return step.mock.calls.length;
  }

  it.each([30, 60, 120, 144])('runs about 60 steps a second at %i fps', (fps) => {
    expect(Math.abs(countSteps(fps) - 60)).toBeLessThanOrEqual(1);
  });

  it('limits catch-up after a long pause', () => {
    const step = vi.fn();
    createFixedTimestep({ timestep: 0.05, maxFrameTime: 0.12, step })(30);
    expect(step).toHaveBeenCalledTimes(2);
  });
});
