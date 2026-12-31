import { QUALITY } from '../../shared/config.js';
import { AUTO, CUSTOM } from '../qualitySettings.js';

// How the menu calls the options of the config and their values.
const PRESET_NAMES = { high: 'High', medium: 'Medium', low: 'Low' };
const PRESET_NOTES = {
  auto: 'Picked for this device.',
  high: 'Best look.',
  medium: 'Good look, less work for the device.',
  low: 'Smooth on slow phones.',
  custom: 'Your own mix.'
};
const OPTION_NAMES = {
  shadows: { name: 'Shadows', values: { off: 'Off', on: 'On' } },
  surfaces: { name: 'Surfaces', values: { simple: 'Simple', full: 'Full' } },
  view: { name: 'View distance', values: { near: 'Near', medium: 'Medium', far: 'Far' } },
  sharpness: {
    name: 'Sharpness',
    values: { low: 'Low', medium: 'Medium', high: 'High' }
  },
  detail: { name: 'Street detail', values: { less: 'Less', all: 'All' } }
};

// The fewest pixels for each point of the screen that somebody can choose.
const LEAST_SHARPNESS = Math.min(
  ...Object.values(QUALITY.options.sharpness.low.mostSharpness)
);

// Auto, with what it gives on this device.
const nameAuto = (quality) => `Auto (${PRESET_NAMES[quality.getAutoPreset()]})`;

// What the graphics are set to, in a word or two.
export function nameGraphics(quality) {
  const preset = quality.getPreset();
  if (preset === AUTO) return nameAuto(quality);
  return PRESET_NAMES[preset] ?? 'Custom';
}

// What the chosen preset is good for.
export const describePreset = (quality) => PRESET_NOTES[quality.getPreset()];

// The presets to choose from, as { id, name, isHidden }. Custom only shows while it is what the player has. Then auto
// is short, or both would not fit on a small phone.
export function listPresets(quality) {
  const presets = Object.entries(PRESET_NAMES).map(([id, name]) => ({ id, name }));
  const isCustom = quality.getPreset() === CUSTOM;
  const all = [
    { id: AUTO, name: isCustom ? 'Auto' : nameAuto(quality) },
    ...presets,
    { id: CUSTOM, name: 'Custom' }
  ];
  return all.map((preset) => ({
    ...preset,
    isHidden: preset.id === CUSTOM && !isCustom
  }));
}

// The single options, as { id, name, chosen, values: [{ id, name }], isHidden }. `screenSharpness` is how many pixels the screen
// has for each of its points. Many computers have so few that the sharpness would change nothing.
export function listGraphics(quality, screenSharpness) {
  return quality.listOptions().map(({ name: id, value: chosen, values }) => ({
    id,
    name: OPTION_NAMES[id].name,
    chosen,
    values: values.map((value) => ({ id: value, name: OPTION_NAMES[id].values[value] })),
    isHidden: id === 'sharpness' && screenSharpness <= LEAST_SHARPNESS
  }));
}
