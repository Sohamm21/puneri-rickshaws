import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeyboard } from '../client/input/keyboard.js';

describe('keyboard', () => {
  let keyboard;
  let send;

  beforeEach(() => {
    const listeners = {};
    vi.stubGlobal('window', {
      addEventListener: (type, listener) => (listeners[type] = listener)
    });
    send = (type, code) => listeners[type]({ code, preventDefault() {} });
    keyboard = createKeyboard({ onHorn() {}, onSpit() {} });
    keyboard.setEnabled(true);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('drives forward even if the release of the reverse key was missed', () => {
    send('keydown', 'KeyS');
    expect(keyboard.read().throttle).toBe(-1);
    send('keydown', 'KeyW');
    expect(keyboard.read().throttle).toBe(1);
    send('keyup', 'KeyW');
    expect(keyboard.read().throttle).toBe(-1);
  });

  it('lets go of everything when a menu opens over the game', () => {
    send('keydown', 'KeyW');
    send('keydown', 'Space');
    send('contextmenu');
    expect(keyboard.read()).toEqual({ throttle: 0, brake: 0, steer: 0 });
  });

  it('ignores driving keys while switched off', () => {
    keyboard.setEnabled(false);
    send('keydown', 'KeyW');
    expect(keyboard.read().throttle).toBe(0);
  });
});
