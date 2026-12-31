import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQuality, getNumbers, pickPreset } from '../client/quality.js';
import { cleanQuality } from '../client/qualitySettings.js';
import { measureDrawing } from '../client/speedTest.js';
import { QUALITY } from '../shared/config.js';

const { frames, inRow, settling, slowFrame } = QUALITY.slowDrive;
const FAST = () => 1;
const { slowest } = QUALITY.speedTest;
const USUAL = () => slowest.medium;
const SLOW = () => slowest.medium * 1.5;
const HIGH = getNumbers(QUALITY.presets.high);
const MEDIUM = getNumbers(QUALITY.presets.medium);
const LOW = getNumbers(QUALITY.presets.low);

const createPhone = ({ onChange = () => {}, address = null, measure = FAST } = {}) =>
  createQuality(onChange, { address, isTouch: true, measure });
const createComputer = ({ address = null } = {}) =>
  createQuality(() => {}, { address, isTouch: false, measure: SLOW });

// Drives long enough to notice, with frames of the same length.
function drive(quality, frameTime) {
  for (let i = 0; i < settling + frames * inRow; i++) quality.watch(frameTime);
}

// What a browser would keep.
function createStorage() {
  const kept = new Map();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, value)
  };
}

beforeEach(() => vi.stubGlobal('localStorage', createStorage()));
afterEach(() => vi.unstubAllGlobals());

describe('the presets', () => {
  it('give the numbers that the game has always had as the best one', () => {
    expect(HIGH).toEqual({
      hasShadows: true,
      hasFullSurfaces: true,
      surfaceSharpness: 8,
      viewDistance: 320,
      trafficDistance: 330,
      mostSharpness: { usual: 2, phone: 3 },
      hasDecoration: true
    });
  });

  it('keep the shadows on medium, with a shorter view and no litter', () => {
    expect(MEDIUM).toEqual({
      hasShadows: true,
      hasFullSurfaces: true,
      surfaceSharpness: 8,
      viewDistance: 220,
      trafficDistance: 230,
      mostSharpness: { usual: 1.5, phone: 2 },
      hasDecoration: false
    });
  });
});

describe('the automatic choice', () => {
  it('never gives a computer less, and does not even measure it', () => {
    const measure = vi.fn(SLOW);
    expect(pickPreset({ isTouch: false, tooSlow: 'medium', measure })).toBe('high');
    expect(measure).not.toHaveBeenCalled();
  });

  it('gives a phone what it is fast enough for', () => {
    expect(createPhone({ measure: SLOW }).getNumbers()).toEqual(LOW);
    expect(createPhone({ measure: USUAL }).getNumbers()).toEqual(MEDIUM);
    expect(createPhone({ measure: () => slowest.high }).getAutoPreset()).toBe('high');
    expect(createPhone({ measure: FAST }).getNumbers()).toEqual(HIGH);
  });

  it('remembers a slow drive for the next visit, and changes nothing now', () => {
    const onChange = vi.fn();
    const quality = createPhone({ onChange });
    drive(quality, slowFrame * 1.2);
    expect(quality.getNumbers()).toEqual(HIGH);
    expect(onChange).not.toHaveBeenCalled();
    expect(createPhone().getAutoPreset()).toBe('medium');
    expect(createComputer().getNumbers()).toEqual(HIGH);
  });

  it('goes down one level after each slow drive, until there is none left', () => {
    const levels = [];
    for (let visit = 0; visit < 4; visit++) {
      const quality = createPhone();
      levels.push(quality.getAutoPreset());
      drive(quality, slowFrame * 1.2);
      // Twice on the same page is still one level.
      drive(quality, slowFrame * 1.2);
    }
    expect(levels).toEqual(['high', 'medium', 'low', 'low']);
  });

  it('goes down from what the phone had, and never up again', () => {
    drive(createPhone({ measure: USUAL }), slowFrame * 1.2);
    expect(createPhone({ measure: FAST }).getAutoPreset()).toBe('low');
  });

  it('does not mind a phone that saves its battery, or one slow moment', () => {
    const quality = createPhone();
    drive(quality, 1 / 30);
    for (let i = 0; i < frames * (inRow - 1); i++) quality.watch(slowFrame * 2);
    drive(quality, 1 / 60);
    expect(createPhone().getAutoPreset()).toBe('high');
  });

  it('gives a Galaxy S8 the fastest one, also at its best moment', () => {
    expect(createPhone({ measure: () => 11 }).getAutoPreset()).toBe('low');
  });
});

// A canvas whose graphics card does nothing, and can or cannot use the program for the test.
function createCanvas({ isLinked = true } = {}) {
  const loseContext = vi.fn();
  const answers = {
    getProgramParameter: () => isLinked,
    getExtension: () => ({ loseContext })
  };
  const gl = new Proxy(answers, { get: (known, name) => known[name] ?? (() => ({})) });
  return { canvas: { getContext: () => gl }, loseContext };
}

describe('the drawing test', () => {
  it('counts the best picture, but not the first, and frees the graphics card', () => {
    const { canvas, loseContext } = createCanvas();
    const times = [0, 10, 40, 40, 44, 50, 70];
    expect(measureDrawing(3, { canvas, getNow: () => times.shift() })).toBe(4);
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('counts as slow where nothing can be drawn', () => {
    expect(measureDrawing(3, { canvas: { getContext: () => null } })).toBe(Infinity);
    const { canvas, loseContext } = createCanvas({ isLinked: false });
    expect(measureDrawing(3, { canvas })).toBe(Infinity);
    expect(loseContext).toHaveBeenCalledOnce();
  });
});

describe('the choice of the player', () => {
  it('wins over the automatic one, also on a computer', () => {
    createComputer().choosePreset('low');
    expect(createComputer().getNumbers()).toEqual(LOW);
    createComputer().choosePreset('high');
    const slow = createPhone({ measure: SLOW });
    expect(slow.getNumbers()).toEqual(HIGH);
    // For a menu that says "Auto (Low)".
    expect(slow.getAutoPreset()).toBe('low');
  });

  it('is not disturbed by a slow drive, and neither is an address for testing', () => {
    createPhone().choosePreset('high');
    drive(createPhone(), 0.2);
    createPhone().choosePreset('auto');
    drive(createPhone({ address: 'high' }), 0.2);
    expect(createPhone().getAutoPreset()).toBe('high');
  });

  it('becomes custom with a single option, and keeps the others', () => {
    const quality = createPhone({ measure: SLOW });
    quality.chooseOption('view', 'medium');
    expect(quality.getPreset()).toBe('custom');
    const next = createPhone();
    expect(next.getPreset()).toBe('custom');
    expect(next.getNumbers()).toEqual({ ...LOW, ...QUALITY.options.view.medium });
  });

  it('takes any mix', () => {
    for (const [option, values] of Object.entries(QUALITY.options)) {
      for (const [value, numbers] of Object.entries(values)) {
        const quality = createComputer();
        quality.choosePreset('high');
        quality.chooseOption(option, value);
        expect(quality.getNumbers()).toEqual({ ...HIGH, ...numbers });
        const shown = quality.listOptions().find(({ name }) => name === option);
        expect(shown.value).toBe(value);
      }
    }
  });

  it('tells the street about every change', () => {
    const onChange = vi.fn();
    const quality = createPhone({ onChange });
    quality.chooseOption('view', 'near');
    expect(onChange).toHaveBeenLastCalledWith({ ...HIGH, ...QUALITY.options.view.near });
    quality.choosePreset('low');
    expect(onChange).toHaveBeenLastCalledWith(LOW);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('ignores what does not exist', () => {
    const quality = createPhone();
    quality.choosePreset('ultra');
    quality.chooseOption('view', 'endless');
    quality.chooseOption('rain', 'on');
    expect(quality.getPreset()).toBe('auto');
  });
});

describe('the address', () => {
  it('wins over everything that was kept, for testing', () => {
    createComputer().choosePreset('high');
    expect(createComputer({ address: 'low' }).getNumbers()).toEqual(LOW);
    expect(createPhone({ address: 'high', measure: SLOW }).getNumbers()).toEqual(HIGH);
    expect(createComputer().getPreset()).toBe('high');
  });
});

describe('what is kept in the browser', () => {
  it('falls back for anything unknown', () => {
    for (const saved of [
      null,
      'low',
      7,
      { preset: 'toString', options: 3, tooSlow: 'constructor' },
      { preset: 'lite', wasSlow: true },
      { preset: 'full' }
    ])
      expect(cleanQuality(saved)).toEqual({
        preset: 'auto',
        options: QUALITY.presets.high,
        tooSlow: null
      });
    const options = { view: 'near', shadows: 'constructor' };
    expect(cleanQuality({ preset: 'custom', options }).options).toEqual({
      ...QUALITY.presets.high,
      view: 'near'
    });
  });

  it('is not needed for playing', () => {
    const refuse = () => {
      throw new Error('refused');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    const quality = createPhone();
    quality.choosePreset('low');
    expect(quality.getNumbers()).toEqual(LOW);
  });
});
