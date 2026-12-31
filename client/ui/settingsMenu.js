import { createChoice } from './choice.js';
import { createDialog } from './dialog.js';
import {
  describePreset,
  listGraphics,
  listPresets,
  nameGraphics
} from './graphicsChoices.js';

const find = (id) => document.getElementById(id);

// One option, as its name and a strip with its values.
function createRow({ id, name, chosen, values }) {
  const row = document.createElement('div');
  row.id = `graphics-row-${id}`;
  row.className = 'graphics-row';
  row.setAttribute('role', 'radiogroup');
  row.setAttribute('aria-label', name);
  const label = document.createElement('span');
  label.append(name);
  const strip = document.createElement('div');
  strip.className = 'choices is-tabs';
  strip.append(...values.map((value) => createChoice(`graphics-${id}`, value, chosen)));
  row.append(label, strip);
  return row;
}

// The settings outside a match: the sound, which is up to volumeControl.js, and the graphics. The settings while
// driving have the sound already, and open it with the graphics alone. `quality` comes from quality.js.
// Returns { close }.
export function createSettingsMenu({ quality }) {
  const element = find('settings-menu');
  const presets = find('graphics-presets');
  const rows = find('graphics-rows');
  const dialog = createDialog(element, find('settings-menu-close'));

  // Says in the settings while driving what is chosen.
  function showOutside() {
    find('settings-graphics').textContent = nameGraphics(quality);
  }

  // Puts in everything that can be chosen. Only once somebody looks, because auto may have to measure the phone.
  function fill() {
    presets.append(
      ...listPresets(quality).map((preset) =>
        createChoice('graphics-preset', preset, quality.getPreset())
      )
    );
    rows.append(...listGraphics(quality, window.devicePixelRatio).map(createRow));
  }

  // One of the choices, as its radio button.
  const findChoice = (name, value) =>
    element.querySelector(`[name='graphics-${name}'][value='${value}']`);

  // Shows everything as it is set now. The choices stay the same elements, so that the plates can slide.
  function show() {
    if (!presets.hasChildNodes()) fill();
    for (const { id, name, isHidden } of listPresets(quality)) {
      const choice = findChoice('preset', id).parentElement;
      choice.hidden = isHidden;
      choice.lastChild.data = name;
    }
    findChoice('preset', quality.getPreset()).checked = true;
    const options = listGraphics(quality, window.devicePixelRatio);
    for (const { id, chosen, isHidden } of options) {
      find(`graphics-row-${id}`).hidden = isHidden;
      findChoice(id, chosen).checked = true;
    }
    find('graphics-note').textContent = describePreset(quality);
    find('graphics-later').hidden = !quality.isWaiting();
    showOutside();
  }

  // Opens it with the sound, or with the graphics alone.
  function open(hasSound) {
    find('settings-menu-title').textContent = hasSound ? 'Settings' : 'Graphics';
    find('graphics-title').textContent = hasSound ? 'Graphics' : 'Quality';
    find('menu-sound').hidden = !hasSound;
    show();
    dialog.open();
  }

  presets.addEventListener('change', ({ target }) => {
    quality.choosePreset(target.value);
    show();
  });
  rows.addEventListener('change', ({ target }) => {
    quality.chooseOption(target.name.replace('graphics-', ''), target.value);
    show();
  });
  find('menu-settings').addEventListener('click', () => open(true));
  find('open-graphics').addEventListener('click', () => open(false));
  showOutside();

  return { close: dialog.close };
}
