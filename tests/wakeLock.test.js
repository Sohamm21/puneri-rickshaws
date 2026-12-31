import { describe, expect, it, vi } from 'vitest';
import { createWakeLock } from '../client/input/wakeLock.js';

// Lets everything go on that waits for the browser.
const settle = () => new Promise((resolve) => setTimeout(resolve));

// A page and a browser that gives locks, and takes them back when the page is hidden.
function createPhone({ refuses = false } = {}) {
  const page = Object.assign(new EventTarget(), { hidden: false });
  const held = new Set();
  const request = vi.fn(async () => {
    if (refuses) throw new Error('NotAllowedError');
    const lock = new EventTarget();
    lock.release = async () => {
      held.delete(lock);
      lock.dispatchEvent(new Event('release'));
    };
    held.add(lock);
    return lock;
  });
  function setHidden(isHidden) {
    page.hidden = isHidden;
    if (isHidden) for (const lock of held) lock.release();
    page.dispatchEvent(new Event('visibilitychange'));
  }
  const wakeLock = createWakeLock({ wakeLock: { request } }, page);
  return { page, held, request, setHidden, wakeLock };
}

describe('keeping the screen on', () => {
  it('lasts from the lobby to the menu, with a single lock', async () => {
    const { held, request, wakeLock } = createPhone();
    wakeLock.setWanted(true);
    wakeLock.setWanted(true);
    await settle();
    wakeLock.setWanted(true);
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    expect(held.size).toBe(1);
    wakeLock.setWanted(false);
    await settle();
    expect(held.size).toBe(0);
  });

  it('starts again after another app, but not in the menu', async () => {
    const { held, setHidden, wakeLock } = createPhone();
    wakeLock.setWanted(true);
    await settle();
    setHidden(true);
    await settle();
    expect(held.size).toBe(0);
    setHidden(false);
    await settle();
    expect(held.size).toBe(1);
    wakeLock.setWanted(false);
    setHidden(true);
    setHidden(false);
    await settle();
    expect(held.size).toBe(0);
  });

  it('gives back what comes after the player has left', async () => {
    const { held, wakeLock } = createPhone();
    wakeLock.setWanted(true);
    wakeLock.setWanted(false);
    await settle();
    expect(held.size).toBe(0);
  });

  it('does nothing where the browser refuses or cannot, and asks again later', async () => {
    const { request, wakeLock } = createPhone({ refuses: true });
    wakeLock.setWanted(true);
    await settle();
    wakeLock.setWanted(true);
    await settle();
    expect(request).toHaveBeenCalledTimes(2);
    expect(() => createWakeLock({}, new EventTarget()).setWanted(true)).not.toThrow();
  });
});
