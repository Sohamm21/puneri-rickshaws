import { describe, expect, it, vi } from 'vitest';
import { createPassengerCalls } from '../client/world/passengers/calls.js';
import { PASSENGERS } from '../shared/config.js';

const { reach, talkingReach, repeat, betweenTwo } = PASSENGERS.calls;
const DRIVER = { x: 0, z: 0, yaw: 0 };
const near = (talkingReach + reach) / 2;

// Runs the calls for some seconds and returns everything that was called.
function listen(waiting, driver, seconds) {
  const onCall = vi.fn();
  const calls = createPassengerCalls(onCall);
  for (let time = 0; time < seconds; time += 0.1) calls.update(waiting, driver, 0.1);
  return onCall.mock.calls.map(([call]) => call);
}

describe('passengers who call an auto', () => {
  it('call when it is near, and not from far away or while talking', () => {
    const at = (z) => [{ id: 1, isWoman: true, x: 0, z }];
    expect(listen(at(-near), DRIVER, 1)).toHaveLength(1);
    expect(listen(at(-reach - 1), DRIVER, 1)).toHaveLength(0);
    expect(listen(at(-talkingReach + 1), DRIVER, 1)).toHaveLength(0);
  });

  it('are heard from their side, louder when nearer', () => {
    const [right] = listen([{ id: 1, x: near, z: 0 }], DRIVER, 0.1);
    expect(right.pan).toBeCloseTo(1);
    // Turned round, the same person is on the left.
    const turned = { ...DRIVER, yaw: Math.PI };
    expect(listen([{ id: 1, x: near, z: 0 }], turned, 0.1)[0].pan).toBeCloseTo(-1);
    const [closer] = listen([{ id: 1, x: talkingReach + 1, z: 0 }], DRIVER, 0.1);
    expect(closer.share).toBeGreaterThan(right.share);
  });

  it('do not shout all at once, nor all the time', () => {
    const two = [
      { id: 1, x: near, z: 0 },
      { id: 2, x: -near, z: 1 }
    ];
    expect(listen(two, DRIVER, betweenTwo - 0.2)).toHaveLength(1);
    expect(listen(two, DRIVER, betweenTwo + 0.2)).toHaveLength(2);
    expect(listen([two[0]], DRIVER, repeat - 0.2)).toHaveLength(1);
    expect(listen([two[0]], DRIVER, repeat + 0.2)).toHaveLength(2);
  });
});
