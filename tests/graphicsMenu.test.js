import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQuality } from '../client/quality.js';
import {
  describePreset,
  listGraphics,
  listPresets,
  nameGraphics
} from '../client/ui/graphicsChoices.js';
import { QUALITY } from '../shared/config.js';

const SHARP_SCREEN = 3;
const createPhone = (time = 1) =>
  createQuality(() => {}, { address: null, isTouch: true, measure: () => time });
const createSlowPhone = () => createPhone(QUALITY.speedTest.slowest.medium * 1.5);
const getNames = (choices) =>
  choices.filter(({ isHidden }) => !isHidden).map(({ name }) => name);

// What is chosen now, as { shadows: 'on', … }.
const getChosen = (quality) =>
  Object.fromEntries(
    listGraphics(quality, SHARP_SCREEN).map(({ id, chosen }) => [id, chosen])
  );

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} }));
afterEach(() => vi.unstubAllGlobals());

describe('the graphics menu', () => {
  it('begins with auto and says what that gives here', () => {
    expect(nameGraphics(createPhone())).toBe('Auto (High)');
    expect(nameGraphics(createPhone(QUALITY.speedTest.slowest.medium))).toBe(
      'Auto (Medium)'
    );
    expect(nameGraphics(createSlowPhone())).toBe('Auto (Low)');
    expect(getNames(listPresets(createPhone()))).toEqual([
      'Auto (High)',
      'High',
      'Medium',
      'Low'
    ]);
  });

  it('shows custom only after a single change', () => {
    const quality = createPhone();
    quality.chooseOption('view', 'medium');
    expect(nameGraphics(quality)).toBe('Custom');
    expect(getNames(listPresets(quality))).toEqual([
      'Auto',
      'High',
      'Medium',
      'Low',
      'Custom'
    ]);
    expect(getChosen(quality)).toEqual({ ...QUALITY.presets.high, view: 'medium' });
    quality.choosePreset('auto');
    expect(getNames(listPresets(quality))).not.toContain('Custom');
  });

  it('sets every option with a preset', () => {
    const quality = createPhone();
    for (const [preset, options] of Object.entries(QUALITY.presets)) {
      quality.choosePreset(preset);
      expect(getChosen(quality)).toEqual(options);
      expect(describePreset(quality)).toBeTruthy();
    }
  });

  it('has a name for everything in the config', () => {
    const quality = createPhone();
    expect(getNames(listPresets(quality))).not.toContain(undefined);
    for (const { name, values } of listGraphics(quality, SHARP_SCREEN)) {
      expect(name).toBeTruthy();
      for (const value of values) expect(value.name).toBeTruthy();
    }
  });

  it('leaves out the sharpness where the screen cannot show it', () => {
    expect(getNames(listGraphics(createPhone(), 1))).not.toContain('Sharpness');
    expect(getNames(listGraphics(createPhone(), 1.5))).toContain('Sharpness');
  });
});
