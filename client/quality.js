import { QUALITY } from '../shared/config.js';
import { isPhoneOrTablet } from './input/touchScreen.js';
import {
  AUTO,
  cleanOptions,
  CUSTOM,
  isPreset,
  isValue,
  loadQuality,
  saveQuality
} from './qualitySettings.js';
import { measureDrawing } from './speedTest.js';
import { createFrameWatch } from './world/frameWatch.js';

const { options: OPTIONS, presets: PRESETS } = QUALITY;
// The names of the presets, from the best to the fastest.
const LEVELS = Object.keys(PRESETS);
const [BEST] = LEVELS;
const FASTEST = LEVELS.at(-1);

// The preset in the address of the page, for testing, or null.
function getPresetInAddress() {
  const name = new URLSearchParams(window.location.search).get('quality');
  return name !== null && isPreset(name) ? name : null;
}

// The numbers of the config for a value of every option, all in one object.
export function getNumbers(options) {
  const numbers = Object.entries(cleanOptions(options)).map(
    ([option, value]) => OPTIONS[option][value]
  );
  return Object.assign({}, ...numbers);
}

// The preset that the game chooses by itself. A computer always gets the best one. A phone gets the one that it is fast
// enough for, but always one below `tooSlow`, the lowest one that it has driven slowly with, or null.
export function pickPreset({ isTouch, tooSlow, measure }) {
  if (!isTouch) return BEST;
  const left = LEVELS.slice(LEVELS.indexOf(tooSlow) + 1);
  if (left.length <= 1) return FASTEST;
  const time = measure();
  return left.find((name) => time <= QUALITY.speedTest.slowest[name]) ?? FASTEST;
}

// How much of the street this page draws, and the choices for the menu. Create it once, before the street is
// built. `onChange` gets the new numbers after every change, and `isWaiting` says whether some of them only show after
// the match. The other arguments are for tests.
export function createQuality(
  onChange,
  {
    isWaiting = () => false,
    address = getPresetInAddress(),
    isTouch = isPhoneOrTablet(),
    measure = () => measureDrawing(QUALITY.speedTest.tries)
  } = {}
) {
  let settings = loadQuality();
  // What 'auto' gives here. Found out when it is first needed, and then it stays while the page is open.
  let autoPreset = null;
  // The preset in the address counts until the player chooses something.
  let preset = address ?? settings.preset;
  const watchDrive = createFrameWatch(QUALITY.slowDrive, rememberSlow);

  function getAutoPreset() {
    autoPreset ??= pickPreset({ isTouch, tooSlow: settings.tooSlow, measure });
    return autoPreset;
  }

  // The value of every option now.
  function getOptions() {
    if (preset === CUSTOM) return settings.options;
    return PRESETS[preset === AUTO ? getAutoPreset() : preset];
  }

  function choose(chosen, options) {
    preset = chosen;
    settings = { ...settings, preset, options };
    saveQuality(settings);
    onChange(getNumbers(getOptions()));
  }

  // Lets the player have 'auto' or one of the presets.
  function choosePreset(name) {
    if (name === AUTO || isPreset(name)) choose(name, settings.options);
  }

  // Gives one option another value and leaves the others as they are.
  function chooseOption(option, value) {
    if (isValue(option, value)) choose(CUSTOM, { ...getOptions(), [option]: value });
  }

  // Everything that can be chosen, with what it is now, as { name, value, values }.
  function listOptions() {
    const now = getOptions();
    return Object.entries(OPTIONS).map(([name, values]) => ({
      name,
      value: now[name],
      values: Object.keys(values)
    }));
  }

  // What this phone has was too much for it. Nothing changes now, in the middle of a match.
  function rememberSlow() {
    settings = { ...settings, tooSlow: getAutoPreset() };
    saveQuality(settings);
  }

  // Call once per frame while driving, with the seconds that it took.
  function watch(frameTime) {
    if (!isTouch || preset !== AUTO) return;
    const now = getAutoPreset();
    if (now !== FASTEST && now !== settings.tooSlow) watchDrive(frameTime);
  }

  return {
    getNumbers: () => getNumbers(getOptions()),
    getPreset: () => preset,
    getAutoPreset,
    listOptions,
    choosePreset,
    chooseOption,
    isWaiting,
    watch
  };
}
