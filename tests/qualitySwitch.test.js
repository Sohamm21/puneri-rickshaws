import { describe, expect, it, vi } from 'vitest';
import { createQualitySwitch } from '../client/qualitySwitch.js';

const LESS = { hasShadows: false, hasDecoration: false, viewDistance: 140 };
const ALL = { hasShadows: true, hasDecoration: true, viewDistance: 320 };

// Lets everything go on that is ready to.
const settle = () => new Promise((resolve) => setTimeout(resolve));

// A part that is not there yet. Its preparation takes until `finish` is called.
function createPart({ isQuick = false } = {}) {
  const part = { isThere: false, isOn: false, running: 0, most: 0, finish: null };
  part.actions = {
    isReady: (isOn) => !isOn || part.isThere,
    isQuick: () => isQuick,
    prepare: vi.fn(async () => {
      part.running++;
      part.most = Math.max(part.most, part.running);
      await new Promise((resolve) => (part.finish = resolve));
      part.running--;
      part.isThere = true;
    }),
    show: vi.fn((isOn) => (part.isOn = isOn))
  };
  return part;
}

function createStreet() {
  const shadows = createPart();
  const decoration = createPart({ isQuick: true });
  let isDriving = false;
  const quality = createQualitySwitch(
    LESS,
    { hasShadows: shadows.actions, hasDecoration: decoration.actions },
    () => isDriving
  );
  return { shadows, decoration, quality, setDriving: (isOn) => (isDriving = isOn) };
}

describe('changing the graphics while the page is open', () => {
  it('prepares nothing that nobody wants', async () => {
    const { shadows, decoration, quality } = createStreet();
    await quality.goOn();
    await quality.set({ ...LESS, viewDistance: 220 });
    expect(shadows.actions.prepare).not.toHaveBeenCalled();
    expect(decoration.actions.prepare).not.toHaveBeenCalled();
  });

  it('prepares one part after the other, and each only once', async () => {
    const { shadows, decoration, quality } = createStreet();
    const isDone = quality.set(ALL);
    await settle();
    expect(decoration.actions.prepare).not.toHaveBeenCalled();
    shadows.finish();
    await settle();
    decoration.finish();
    await isDone;
    expect([shadows.isOn, decoration.isOn]).toEqual([true, true]);
    for (let i = 0; i < 10; i++) {
      await quality.set(LESS);
      expect([shadows.isOn, decoration.isOn]).toEqual([false, false]);
      await quality.set(ALL);
      expect([shadows.isOn, decoration.isOn]).toEqual([true, true]);
    }
    expect(shadows.actions.prepare).toHaveBeenCalledTimes(1);
    expect(decoration.actions.prepare).toHaveBeenCalledTimes(1);
  });

  it('ends in the last of several quick changes', async () => {
    const { shadows, quality } = createStreet();
    const onlyShadows = { ...LESS, hasShadows: true };
    quality.set(onlyShadows);
    quality.set(LESS);
    quality.set(onlyShadows);
    const isDone = quality.set(LESS);
    await settle();
    shadows.finish();
    await isDone;
    expect(shadows.most).toBe(1);
    expect(shadows.actions.prepare).toHaveBeenCalledTimes(1);
    expect(shadows.isOn).toBe(false);
  });

  it('keeps what would stop the picture until the match is over', async () => {
    const { shadows, decoration, quality, setDriving } = createStreet();
    setDriving(true);
    const isDone = quality.set(ALL);
    await settle();
    decoration.finish();
    await isDone;
    expect(decoration.isOn).toBe(true);
    expect(shadows.actions.prepare).not.toHaveBeenCalled();
    expect(quality.isWaiting()).toBe(true);
    setDriving(false);
    const isRest = quality.goOn();
    await settle();
    expect(quality.isWaiting()).toBe(false);
    shadows.finish();
    await isRest;
    expect(shadows.isOn).toBe(true);
  });

  it('works at once while driving if the part is there, also when nothing waits any more', async () => {
    const { shadows, quality, setDriving } = createStreet();
    setDriving(true);
    quality.set({ ...LESS, hasShadows: true });
    expect(quality.isWaiting()).toBe(true);
    quality.set(LESS);
    expect(quality.isWaiting()).toBe(false);
    shadows.isThere = true;
    quality.set({ ...LESS, hasShadows: true });
    expect(shadows.isOn).toBe(true);
    expect(quality.isWaiting()).toBe(false);
  });

  it('goes on after a preparation that failed', async () => {
    const { shadows, quality } = createStreet();
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    shadows.actions.prepare.mockRejectedValueOnce(new Error('lost the graphics card'));
    await quality.set({ ...LESS, hasShadows: true });
    expect(shadows.isOn).toBe(false);
    const isDone = quality.goOn();
    await settle();
    shadows.finish();
    await isDone;
    expect(shadows.isOn).toBe(true);
  });
});
