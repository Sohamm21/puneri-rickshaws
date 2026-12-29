import { afterEach, describe, expect, it, vi } from 'vitest';
import { enterFullScreen } from '../client/input/fullScreen.js';

// Pretends to be a phone or a computer, whose page has this `requestFullscreen`.
function pretend({ isPhone, requestFullscreen, fullscreenElement = null }) {
  vi.stubGlobal('matchMedia', () => ({ matches: isPhone }));
  vi.stubGlobal('document', {
    documentElement: { requestFullscreen },
    fullscreenElement
  });
}

describe('full screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is only for phones, and only asked for once', async () => {
    const requestFullscreen = vi.fn(async () => {});
    pretend({ isPhone: false, requestFullscreen });
    await enterFullScreen();
    pretend({ isPhone: true, requestFullscreen, fullscreenElement: {} });
    await enterFullScreen();
    expect(requestFullscreen).not.toHaveBeenCalled();
    pretend({ isPhone: true, requestFullscreen });
    await enterFullScreen();
    expect(requestFullscreen).toHaveBeenCalledOnce();
  });

  it('goes on without it on an iPhone, or if the browser refuses', async () => {
    pretend({ isPhone: true, requestFullscreen: undefined });
    await expect(enterFullScreen()).resolves.toBeUndefined();
    pretend({ isPhone: true, requestFullscreen: () => Promise.reject(new Error('no')) });
    await expect(enterFullScreen()).resolves.toBeUndefined();
  });
});
