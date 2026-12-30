import { createChoice } from './choice.js';
import { drawButton, drawSign } from './howToPlayPictures.js';
import { KEY_GROUPS, RULES, TOUCHES } from './howToPlayTexts.js';

const CONTROLS = 'controls';

const find = (id) => document.getElementById(id);

// An element with a class and its children, which can also be text.
function build(tag, className, ...children) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
}

// Puts a text of howToPlayTexts.js into an element, with the signs of the mini map in it.
function fillText(element, text) {
  element.innerHTML = text.replace(/\[(\w+)\]/g, (_, id) => drawSign(id));
  return element;
}

// One step or note: what it is about, and a line on it.
const createRule = (tag, { title, text }) =>
  build(tag, 'how-rule', build('h3', '', title), fillText(build('p', ''), text));

// All rules of a mode. Small screens show the steps and the notes one after the other.
const createRules = ({ goal, steps, notes }) => [
  build('p', 'how-goal', goal),
  build('ol', 'how-steps', ...steps.map((step) => createRule('li', step))),
  build('div', 'how-notes', ...notes.map((note) => createRule('section', note)))
];

// A list of controls, each as what it does and what to press.
const createControls = (controls) =>
  build(
    'dl',
    'how-controls',
    ...controls.map(({ signs, action }) =>
      build('div', '', build('dt', '', ...signs), build('dd', '', action))
    )
  );

// One group of keys with its title.
const createKeyGroup = ({ title, controls }) =>
  build(
    'section',
    '',
    build('h3', '', title),
    createControls(
      controls.map(({ keys, action }) => ({
        signs: keys.map((key) => build('kbd', '', key)),
        action
      }))
    )
  );

// The keys and the buttons. The styles show the ones that this screen has.
const createAllControls = () => [
  build('div', 'how-keys', ...KEY_GROUPS.map(createKeyGroup)),
  build(
    'div',
    'how-touch',
    createControls(
      TOUCHES.map(({ icons, action }) => ({ signs: icons.map(drawButton), action }))
    )
  )
];

// "How to play": the rules of both modes and the controls. Every button with the class `open-how` opens it, on the
// mode that `getMode` returns. Returns { close }.
export function createHowToPlay({ getMode }) {
  const dialog = find('how-to-play');
  const tabs = find('how-tabs');
  const nextButton = find('how-next');
  const parts = {
    ...Object.fromEntries(
      Object.entries(RULES).map(([id, rules]) => [id, createRules(rules)])
    ),
    [CONTROLS]: createAllControls()
  };
  const names = [
    ...Object.entries(RULES).map(([id, { name }]) => ({ id, name })),
    { id: CONTROLS, name: 'Controls' }
  ];

  tabs.append(...names.map((tab) => createChoice('how-tab', tab, null)));
  for (const [id, children] of Object.entries(parts)) {
    parts[id] = build(
      'div',
      `how-part ${id === CONTROLS ? '' : 'is-rules'}`,
      ...children
    );
  }
  find('how-parts').append(...Object.values(parts));

  // Shows the steps or the notes on a small screen. A big one has both beside each other.
  function showPage(page) {
    dialog.dataset.page = page;
    nextButton.textContent = page === 'steps' ? 'Next' : 'Back';
    nextButton.classList.toggle('is-main', page === 'steps');
  }

  // Shows a mode or the controls, from the beginning.
  function showPart(chosen) {
    tabs.querySelector(`[value='${chosen}']`).checked = true;
    for (const [id, part] of Object.entries(parts)) {
      part.classList.toggle('is-shown', id === chosen);
    }
    nextButton.hidden = chosen === CONTROLS;
    showPage('steps');
  }

  tabs.addEventListener('change', ({ target }) => showPart(target.value));
  nextButton.addEventListener('click', () =>
    showPage(dialog.dataset.page === 'steps' ? 'notes' : 'steps')
  );
  // Browsers also mark the focus of a radio button that was clicked, so the page keeps track of who uses keys.
  dialog.addEventListener('pointerdown', () => dialog.classList.remove('has-keys'));
  find('how-close').addEventListener('click', () => dialog.close());
  for (const button of document.querySelectorAll('.open-how')) {
    button.addEventListener('click', () => {
      showPart(getMode());
      dialog.classList.remove('has-keys');
      dialog.showModal();
    });
  }
  // A match may go on behind it, and Esc must not open the settings too. Before all others who listen, and only when
  // keys go down, so that a key that was held already can still be let go.
  window.addEventListener(
    'keydown',
    (event) => {
      if (!dialog.open) return;
      event.stopPropagation();
      dialog.classList.add('has-keys');
    },
    true
  );

  return { close: () => dialog.close() };
}
