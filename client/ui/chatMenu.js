import { CHAT } from '../../shared/config.js';
import { CHAT_SOUNDS } from '../../shared/chatSounds.js';

// Calls `onPress` as soon as a button is touched, also while the other thumb drives, when an iPhone sends no
// click. The Enter key only sends a click.
function listenForPress(button, onPress) {
  button.addEventListener('pointerdown', (event) => {
    // Keeps the focus away from the button, or the space bar would press it instead of drifting.
    event.preventDefault();
    onPress();
  });
  button.addEventListener('click', ({ detail }) => {
    if (detail === 0) onPress();
  });
}

// The chat button while driving, also C, and its menu of sounds. `onChoose` gets the id of a sound, and
// `onOpen` is called when the menu opens. After a sound the player has to wait a little, as the server wants it too.
export function createChatMenu({ onChoose, onOpen }) {
  const box = document.getElementById('chat');
  const button = document.getElementById('chat-button');
  const menu = document.getElementById('chat-menu');
  let waiting = null;

  function setOpen(isOpen) {
    menu.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) onOpen();
  }

  const toggle = () => setOpen(menu.hidden && !waiting);

  // Lets the button rest until the next sound is allowed.
  function rest() {
    button.disabled = true;
    waiting = setTimeout(() => {
      waiting = null;
      button.disabled = false;
    }, CHAT.pause * 1000);
  }

  function choose(id) {
    setOpen(false);
    rest();
    onChoose(id);
  }

  menu.append(
    ...CHAT_SOUNDS.map(({ id, name }) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.textContent = name;
      listenForPress(choice, () => choose(id));
      return choice;
    })
  );
  listenForPress(button, toggle);

  window.addEventListener('keydown', (event) => {
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (box.hidden || event.repeat || isShortcut) return;
    if (event.code === 'KeyC') toggle();
    if (event.code !== 'Escape' || menu.hidden) return;
    setOpen(false);
    // Tells the settings that this press is used up.
    event.preventDefault();
  });
  // Listens before the buttons for driving do, and they still work.
  window.addEventListener(
    'pointerdown',
    ({ target }) => {
      if (!box.contains(target)) setOpen(false);
    },
    true
  );

  return {
    setVisible(isVisible) {
      box.hidden = !isVisible;
      if (!isVisible) setOpen(false);
    }
  };
}
