import { QUALITY } from '../shared/config.js';

const STORAGE_KEY = 'puneri-rickshaws-quality';
const { options: OPTIONS, presets: PRESETS } = QUALITY;

// What a player can choose instead of one of the presets: the game chooses one, or every option has its own value.
export const AUTO = 'auto';
export const CUSTOM = 'custom';

// Whether there is a preset of that name.
export const isPreset = (name) => Object.hasOwn(PRESETS, name);

// Whether an option can have that value.
export const isValue = (option, value) =>
  Object.hasOwn(OPTIONS, option) && Object.hasOwn(OPTIONS[option], value);

// Gives every option one of its values, that of the best preset for anything unknown.
export function cleanOptions(chosen) {
  return Object.fromEntries(
    Object.entries(PRESETS.high).map(([option, best]) => [
      option,
      isValue(option, chosen?.[option]) ? chosen[option] : best
    ])
  );
}

// Turns anything that was stored into { preset, options, tooSlow }. `options` are only used with the preset 'custom',
// and `tooSlow` is the lowest preset that this device was too slow for, or null.
export function cleanQuality(saved) {
  const { preset, options, tooSlow } = saved ?? {};
  const isKnownPreset = (name) => typeof name === 'string' && isPreset(name);
  return {
    preset: preset === CUSTOM || isKnownPreset(preset) ? preset : AUTO,
    options: cleanOptions(options),
    tooSlow: isKnownPreset(tooSlow) ? tooSlow : null
  };
}

// The settings from the last visit. Private windows can refuse to store anything.
export function loadQuality() {
  try {
    return cleanQuality(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return cleanQuality(null);
  }
}

// Keeps the settings for the next visit.
export function saveQuality(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Playing works without it.
  }
}
