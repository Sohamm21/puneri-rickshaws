import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPhoneOrTablet } from '../client/input/touchScreen.js';

// Lets the page run on a device that says this about its main way to point.
function pretendDevice({ hover, pointer }) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: [...query.matchAll(/\((hover|pointer): (\w+)\)/g)].every(
      ([, name, value]) => ({ hover, pointer })[name] === value
    )
  }));
}

describe('knowing a phone', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('knows an ordinary phone', () => {
    pretendDevice({ hover: 'none', pointer: 'coarse' });
    expect(isPhoneOrTablet()).toBe(true);
  });

  it('knows a phone from Samsung, which says that it can hover', () => {
    pretendDevice({ hover: 'hover', pointer: 'coarse' });
    expect(isPhoneOrTablet()).toBe(true);
  });

  it('takes a computer with a mouse for none, also one with a touch screen', () => {
    pretendDevice({ hover: 'hover', pointer: 'fine' });
    expect(isPhoneOrTablet()).toBe(false);
  });
});
