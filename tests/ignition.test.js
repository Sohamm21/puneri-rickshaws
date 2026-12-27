import { describe, expect, it, vi } from 'vitest';
import { createIgnition } from '../client/rickshaw/ignition.js';
import { IGNITION } from '../shared/config.js';

const FRAME = 1 / 60;

// Lets time pass and returns the thickest smoke seen.
function wait(ignition, seconds) {
  let thickest = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    ignition.update(FRAME);
    thickest = Math.max(thickest, ignition.getSmoke());
  }
  return thickest;
}

describe('ignition', () => {
  it('holds the rickshaw until the engine runs, then reports it once', () => {
    const onStarted = vi.fn();
    const ignition = createIgnition(onStarted);
    ignition.start();
    wait(ignition, IGNITION.length - 0.2);
    expect(ignition.isCranking()).toBe(true);
    expect(onStarted).not.toHaveBeenCalled();
    wait(ignition, 1);
    expect(ignition.isCranking()).toBe(false);
    expect(onStarted).toHaveBeenCalledOnce();
  });

  it('smokes more and more while cranking, and stops with it', () => {
    const ignition = createIgnition(() => {});
    ignition.start();
    const early = wait(ignition, IGNITION.length / 3);
    const late = wait(ignition, IGNITION.length / 2);
    expect(early).toBeGreaterThan(0.2);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThanOrEqual(IGNITION.lastCough);
    wait(ignition, IGNITION.length);
    expect(ignition.getSmoke()).toBe(0);
  });

  it('starts from the beginning after the driver left halfway', () => {
    const onStarted = vi.fn();
    const ignition = createIgnition(onStarted);
    ignition.start();
    wait(ignition, IGNITION.length / 2);
    ignition.cancel();
    wait(ignition, IGNITION.length);
    expect(onStarted).not.toHaveBeenCalled();
    ignition.start();
    wait(ignition, IGNITION.length - 0.2);
    expect(ignition.isCranking()).toBe(true);
  });
});
