import { HORNS } from '../../shared/horns.js';
import {
  AUTO_LOOKS,
  BACK_TEXT_LENGTH,
  BIKE_LOOKS,
  BOTTOM_TEXT_LENGTH,
  cleanLook,
  TEXT_STYLES
} from '../../shared/looks.js';
import {
  cleanPlate,
  makePlate,
  PLATE_CITY,
  PLATE_LENGTH
} from '../../shared/numberPlates.js';
import { cleanVehicle, VEHICLES } from '../../shared/vehicles.js';
import { countLeft, limitText } from './backText.js';
import { createChoice } from './choice.js';
import { createPreviewSlot } from './garagePreview.js';
import { drawLoader, drawLook } from './lookPicture.js';
import { addStepper } from './stepper.js';

const LOOKS = { auto: AUTO_LOOKS, bike: BIKE_LOOKS };
const NOTES = {
  loading: 'Loading the preview…',
  ready: '',
  failed: 'The preview cannot be shown here. You can still choose by name and colour.'
};

const find = (id) => document.getElementById(id);

// Resolves once the browser has painted what is on the page now.
const waitForPaint = () =>
  new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

// A look to choose, as a small picture of the vehicle with the name below.
function createLookChoice(vehicle, look, chosen) {
  const choice = createChoice(`garage-${vehicle}`, look, chosen);
  choice.insertAdjacentHTML('afterbegin', drawLook(vehicle, look.id));
  return choice;
}

// The auto or the bike. Its name can be left out where the icon is enough.
function createVehicleChoice(group, vehicle, chosen) {
  const choice = createChoice(group, vehicle, chosen);
  const name = document.createElement('span');
  name.append(choice.lastChild);
  choice.append(name);
  choice.title = vehicle.name;
  return choice;
}

// Lets the garage fill what the keyboard of a phone leaves free, and close with the back button. `onClose` is called
// each time it has closed, in whatever way.
function createGarageDialog(dialog, onClose) {
  // Whether the garage has its own step in the history.
  let hasHistoryStep = false;

  // Two fingers that zoom in change nothing.
  function fitScreen() {
    const { height, offsetTop, scale } = window.visualViewport;
    if (scale > 1.01) return;
    dialog.style.setProperty('--visible-height', `${height}px`);
    dialog.style.setProperty('--visible-top', `${offsetTop}px`);
  }

  if (window.visualViewport) {
    for (const type of ['resize', 'scroll']) {
      window.visualViewport.addEventListener(type, fitScreen);
    }
    fitScreen();
  }
  // Also after Esc, which the browser handles itself, like the focus.
  dialog.addEventListener('close', () => {
    onClose();
    if (hasHistoryStep) window.history.back();
    hasHistoryStep = false;
  });
  window.addEventListener('popstate', () => {
    hasHistoryStep = false;
    if (dialog.open) dialog.close();
  });

  return {
    open() {
      dialog.showModal();
      window.history.pushState({ isGarage: true }, '');
      hasHistoryStep = true;
    }
  };
}

// The garage: the look of the auto and the bike, the text on the back of the auto, the number plate and the horn.
// `player` has the choices so far, as in playerSettings.js. `onChange` gets { plate, look } with every new one, so
// nobody has to save, and `onHorn` the horn that was pressed. `onVehicleChoice` gets a vehicle from the garage only when that
// closes, because the street then has to get it ready. Returns { getChoices }.
export function createGarage({ player, onChange, onHorn, onVehicleChoice }) {
  const dialog = find('garage');
  const view = find('garage-view');
  const note = find('garage-note');
  const loader = find('garage-loader');
  const plateInput = find('player-plate');
  const lookSets = { auto: find('garage-autos'), bike: find('garage-bikes') };

  let look = cleanLook(player.look);
  let { plate } = player;
  // The one in the picture, which is also the one for practising.
  let vehicle = cleanVehicle(player.vehicle);
  let toldVehicle = vehicle;
  let side = 'front';

  const preview = createPreviewSlot({
    waitForPaint,
    load: () => import('../garage/preview.js'),
    createCanvas() {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      view.prepend(canvas);
      return canvas;
    },
    onState(state) {
      view.dataset.state = state;
      note.textContent = NOTES[state];
    }
  });
  // Says which vehicle to get ready, if it is another one now.
  function tellVehicle() {
    if (vehicle === toldVehicle) return;
    toldVehicle = vehicle;
    onVehicleChoice(vehicle);
  }

  const garageDialog = createGarageDialog(dialog, () => {
    preview.close();
    tellVehicle();
  });

  const vehicleSets = [find('garage-vehicles'), find('alone-vehicles')];
  for (const set of vehicleSets) {
    set.append(...VEHICLES.map((choice) => createVehicleChoice(set.id, choice, vehicle)));
  }
  for (const [id, set] of Object.entries(lookSets)) {
    set.append(...LOOKS[id].map((choice) => createLookChoice(id, choice, look[id])));
  }
  find('text-styles').append(
    ...TEXT_STYLES.map((style) => createChoice('text-style', style, look.textStyle))
  );
  find('horns').append(...HORNS.map((horn) => createChoice('horn', horn, player.horn)));
  addStepper(find('horns'));
  plateInput.value = plate;
  plateInput.maxLength = PLATE_LENGTH;

  // Shows a flat picture of the vehicle until the 3D is there.
  function showLoader() {
    if (view.dataset.state !== 'ready')
      loader.innerHTML = drawLoader(vehicle, look[vehicle]);
  }

  // Shows all choices on the vehicle, from the side that matters now.
  function showFrom(newSide, options) {
    side = newSide;
    showLoader();
    preview.show({ vehicle, look, plate, side }, options);
  }

  // Shows the chosen vehicle and the plate in the menu.
  function showSummary() {
    const { name } = LOOKS[vehicle].find(({ id }) => id === look[vehicle]);
    find('garage-picture').innerHTML = drawLook(vehicle, look[vehicle]);
    find('open-garage').setAttribute('aria-label', `Garage. Your ${vehicle}: ${name}`);
    find('garage-plate').textContent = `${PLATE_CITY} ${plate}`;
  }

  // Takes a new look over. `newSide` is the side of the vehicle that it can be seen on. `options` as for showFrom.
  function changeLook(changes, newSide, options) {
    look = cleanLook({ ...look, ...changes });
    showSummary();
    showFrom(newSide, options);
    onChange({ look });
  }

  function changePlate(newPlate) {
    if (newPlate === plate) return;
    plate = newPlate;
    showSummary();
    showFrom('back');
    onChange({ plate });
  }

  // Shows what can be chosen for the auto or the bike, and which of the two it is.
  function showVehicle() {
    for (const set of vehicleSets) {
      set.querySelector(`[value='${vehicle}']`).checked = true;
    }
    for (const [id, set] of Object.entries(lookSets)) set.hidden = id !== vehicle;
    find('garage-text').hidden = vehicle !== 'auto';
  }

  function open() {
    garageDialog.open();
    side = 'front';
    view.dataset.state = 'loading';
    showLoader();
    preview.open({ vehicle, look, plate, side });
  }

  // Makes one of the texts on the back of the auto work, which is the part `key` of the look.
  function addText(input, key, length) {
    const left = find(`${input.id}-left`);
    const showCount = () => {
      const count = countLeft(input.value, length);
      left.textContent = `${count} left`;
      left.classList.toggle('is-full', count === 0);
    };
    input.value = look[key];
    showCount();
    input.addEventListener('input', ({ isComposing }) => {
      const limited = limitText(input.value, length);
      // A keyboard that is still putting a letter together would lose it.
      if (!isComposing && limited !== input.value) input.value = limited;
      showCount();
      changeLook({ [key]: limited }, 'back');
    });
    input.addEventListener('change', () => {
      input.value = look[key];
      showCount();
    });
  }

  find('open-garage').addEventListener('click', open);
  find('open-plate').addEventListener('click', () => {
    open();
    plateInput.focus();
  });
  // Every choice counts at once, so the cross does the same as Done.
  for (const id of ['garage-done', 'garage-close']) {
    find(id).addEventListener('click', () => dialog.close());
  }
  for (const set of vehicleSets) {
    set.addEventListener('change', ({ target }) => {
      vehicle = target.value;
      showVehicle();
      showSummary();
      if (dialog.open) showFrom('front');
      else tellVehicle();
    });
  }
  for (const [id, set] of Object.entries(lookSets)) {
    set.addEventListener('change', ({ target }) =>
      changeLook({ [id]: target.value }, 'front')
    );
  }
  // Also turns the back into view when the chosen one is pressed again.
  find('text-styles').addEventListener('click', ({ target }) => {
    if (!target.matches('input')) return;
    changeLook({ textStyle: target.value }, 'back', { mustTurn: true });
  });
  // Reacts to a click, a tap or the arrow keys, also on the horn that is already chosen.
  find('horns').addEventListener('click', ({ target }) => {
    if (target.matches('input')) onHorn(target.value);
  });

  const textInputs = [find('back-text'), find('bottom-text')];
  addText(textInputs[0], 'text', BACK_TEXT_LENGTH);
  addText(textInputs[1], 'bottomText', BOTTOM_TEXT_LENGTH);
  plateInput.addEventListener('input', () =>
    changePlate(cleanPlate(plateInput.value) || plate)
  );
  // Shows the number as it will be on the plate, or another one if the player cleared it.
  plateInput.addEventListener('change', () => {
    changePlate(cleanPlate(plateInput.value) || makePlate());
    plateInput.value = plate;
  });
  for (const input of [...textInputs, plateInput]) {
    // All are on the back of the vehicle.
    input.addEventListener('focus', () => showFrom('back', { mustTurn: true }));
    // Enter closes the keyboard of a phone.
    input.addEventListener('keydown', ({ code, key, isComposing }) => {
      if ((code === 'Enter' || key === 'Enter') && !isComposing) input.blur();
    });
  }
  new ResizeObserver(() => preview.resize()).observe(view);

  showSummary();
  showVehicle();
  // A number that was only just made up stays the same on the next visit.
  onChange({ plate, look });
  return {
    getChoices: () => ({
      plate,
      look,
      vehicle,
      horn: find('horns').querySelector(':checked').value
    })
  };
}
