import { afterEach, describe, expect, it, vi } from 'vitest';
import { needsHomeScreen } from '../client/ui/fullScreenTip.js';

// Pretends to be a browser on a phone or a computer, or the game on a home screen.
function pretend({ isPhone = true, canFill = false, isInstalled = false }) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query.includes('display-mode') ? isInstalled : isPhone
  }));
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('document', {
    documentElement: { requestFullscreen: canFill ? () => {} : undefined }
  });
}

describe('the tip about the home screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is for an iPhone, until the game is on its home screen', () => {
    pretend({});
    expect(needsHomeScreen()).toBe(true);
    pretend({ isInstalled: true });
    expect(needsHomeScreen()).toBe(false);
    pretend({});
    vi.stubGlobal('navigator', { standalone: true });
    expect(needsHomeScreen()).toBe(false);
  });

  it('is not for Android or a computer', () => {
    pretend({ canFill: true });
    expect(needsHomeScreen()).toBe(false);
    pretend({ isPhone: false });
    expect(needsHomeScreen()).toBe(false);
  });
});
