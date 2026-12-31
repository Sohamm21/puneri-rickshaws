import { describe, expect, it } from 'vitest';
import { watchTyping } from '../client/patientPause.js';

// A page with one element that has the focus, and a clock.
function createFakePage(isTextField) {
  const field = { matches: () => isTextField };
  const listeners = [];
  const page = {
    activeElement: field,
    addEventListener: (type, listener) => listeners.push(listener)
  };
  let now = 100_000;
  const isTyping = watchTyping(page, () => now);
  return {
    page,
    isTyping,
    touch: () => listeners[0]({ target: field }),
    wait: (milliseconds) => (now += milliseconds)
  };
}

describe('waiting for somebody who types', () => {
  it('lasts from the last letter until a few seconds later', () => {
    const { isTyping, touch, wait } = createFakePage(true);
    expect(isTyping()).toBe(false);
    touch();
    wait(1000);
    expect(isTyping()).toBe(true);
    wait(5000);
    expect(isTyping()).toBe(false);
  });

  it('ends as soon as the field is left', () => {
    const { page, isTyping, touch } = createFakePage(true);
    touch();
    page.activeElement = null;
    expect(isTyping()).toBe(false);
  });

  it('does not care about other things to press', () => {
    const { isTyping, touch } = createFakePage(false);
    touch();
    expect(isTyping()).toBe(false);
  });
});
