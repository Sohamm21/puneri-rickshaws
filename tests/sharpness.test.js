import { describe, expect, it, vi } from 'vitest';
import { createSharpness } from '../client/world/sharpness.js';
import { SHARPNESS } from '../shared/config.js';

// Lets many frames of the same length go by.
function run(sharpness, frameTime, count = SHARPNESS.settling + SHARPNESS.frames * 10) {
  for (let i = 0; i < count; i++) sharpness.watch(frameTime);
}

describe('the sharpness of the picture', () => {
  it('is that of the screen, up to a limit', () => {
    const create = (screen) => createSharpness({ screen, most: 3, onChange() {} });
    expect(create(1).getRatio()).toBe(1);
    expect(create(3).getRatio()).toBe(3);
    expect(create(4).getRatio()).toBe(3);
  });

  it('stays while the street runs smoothly, also with a few long frames', () => {
    const onChange = vi.fn();
    const sharpness = createSharpness({ screen: 3, most: 3, onChange });
    for (let i = 0; i < 900; i++) sharpness.watch(i % 10 === 0 ? 0.2 : 1 / 60);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not mind a slow start, or one slow moment', () => {
    const onChange = vi.fn();
    const sharpness = createSharpness({ screen: 3, most: 3, onChange });
    run(sharpness, 1 / 10, SHARPNESS.settling);
    run(sharpness, 1 / 25, SHARPNESS.frames);
    run(sharpness, 1 / 60);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('goes down on a slow phone, but not too far', () => {
    const onChange = vi.fn();
    const sharpness = createSharpness({ screen: 3, most: 3, onChange });
    run(sharpness, 1 / 25);
    expect(sharpness.getRatio()).toBe(SHARPNESS.least);
    expect(onChange).toHaveBeenLastCalledWith(SHARPNESS.least);
  });
});
