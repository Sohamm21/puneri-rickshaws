import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeyboard } from '../client/input/keyboard.js';
import { createSettingsPanel } from '../client/ui/settingsPanel.js';
import { createVolumeControl } from '../client/ui/volumeControl.js';

// Stands in for the page or one of its elements, with only what the menus use.
function createElement() {
  const listeners = [];
  return {
    hidden: false,
    textContent: '',
    attributes: {},
    style: { setProperty() {} },
    focus() {},
    contains: (target) => target === 'inside',
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener: (type, listener) => listeners.push({ type, listener }),
    // Tells everybody who listens, and returns the event.
    send(type, details = {}) {
      const event = {
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...details
      };
      for (const { type: wanted, listener } of listeners) {
        if (wanted === type) listener(event);
      }
      return event;
    }
  };
}

describe('the settings while driving', () => {
  let page;
  let elements;
  let onLeave;
  let isAlone;
  let settings;
  const press = (code) => page.send('keydown', { code });
  const click = (id) => elements[id].send('click', { detail: 1 });
  const isOpen = () => !elements['settings-panel'].hidden;

  beforeEach(() => {
    page = createElement();
    elements = {};
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', {
      getElementById: (id) => (elements[id] ??= createElement())
    });
    onLeave = vi.fn();
    isAlone = false;
    settings = createSettingsPanel({ isAlone: () => isAlone, onLeave });
    settings.setVisible(true);
    settings.close();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens and closes with Esc and its button', () => {
    press('Escape');
    expect(isOpen()).toBe(true);
    expect(elements['settings-button'].attributes['aria-expanded']).toBe('true');
    press('Escape');
    expect(isOpen()).toBe(false);
    click('settings-button');
    expect(isOpen()).toBe(true);
    click('settings-button');
    expect(isOpen()).toBe(false);
  });

  it('closes with a click beside it, and not with one inside', () => {
    press('Escape');
    page.send('pointerdown', { target: 'inside' });
    expect(isOpen()).toBe(true);
    page.send('pointerdown', { target: 'street' });
    expect(isOpen()).toBe(false);
  });

  it('stays shut when Esc closed the chat menu, and away from the road', () => {
    page.send('keydown', { code: 'Escape', defaultPrevented: true });
    expect(isOpen()).toBe(false);
    settings.setVisible(false);
    press('Escape');
    expect(isOpen()).toBe(false);
  });

  it('leaves only after a second question', () => {
    press('Escape');
    click('settings-leave');
    expect(onLeave).not.toHaveBeenCalled();
    expect(elements['settings-ask'].hidden).toBe(false);
    expect(elements['settings-question'].textContent).toContain('cannot come back');
    click('settings-stay');
    expect(elements['settings-ask'].hidden).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();
    click('settings-leave');
    click('settings-go');
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  it('forgets the question when it closes, and asks differently when alone', () => {
    isAlone = true;
    press('Escape');
    click('settings-leave');
    expect(elements['settings-question'].textContent).not.toContain('come back');
    press('Escape');
    press('Escape');
    expect(elements['settings-ask'].hidden).toBe(true);
  });

  it('keeps the driving keys working, with none stuck', () => {
    const keyboard = createKeyboard({
      onHorn() {},
      onTrick() {},
      onView() {},
      onMap() {}
    });
    keyboard.setEnabled(true);
    press('KeyW');
    press('Escape');
    expect(keyboard.read().throttle).toBe(1);
    page.send('keyup', { code: 'KeyW' });
    expect(keyboard.read().throttle).toBe(0);
    press('KeyA');
    expect(keyboard.read().steer).toBe(1);
  });

  it('does not press a focused button with the space bar, only with Enter', () => {
    for (const type of ['keydown', 'keyup']) {
      expect(elements.settings.send(type, { code: 'Space' }).defaultPrevented).toBe(true);
      expect(elements.settings.send(type, { code: 'Enter' }).defaultPrevented).toBe(
        false
      );
    }
  });
});

describe('the volume in two places', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the same after N, a button or a slider', () => {
    const page = createElement();
    const buttons = [createElement(), createElement()];
    const sliders = [createElement(), createElement()];
    vi.stubGlobal('window', page);
    vi.stubGlobal('HTMLInputElement', class {});
    vi.stubGlobal('document', {
      querySelectorAll: (selector) => (selector === '.mute' ? buttons : sliders)
    });
    const onChange = vi.fn();
    createVolumeControl({ sound: { level: 0.6, isMuted: false }, onChange });
    const getShown = () =>
      buttons.map((button, i) => [button.attributes['aria-pressed'], sliders[i].value]);

    page.send('keydown', { code: 'KeyN' });
    expect(getShown()).toEqual(Array(2).fill(['true', '0']));
    buttons[1].send('click');
    expect(getShown()).toEqual(Array(2).fill(['false', '60']));
    sliders[1].value = '25';
    sliders[1].send('input');
    expect(getShown()).toEqual(Array(2).fill(['false', '25']));
    expect(onChange).toHaveBeenLastCalledWith({ level: 0.25, isMuted: false });
  });
});
