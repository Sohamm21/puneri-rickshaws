const KEY_ACTIONS = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'brake',
  KeyE: 'horn',
  KeyQ: 'trick',
  KeyF: 'flash',
  KeyR: 'wipe',
  KeyV: 'view',
  KeyM: 'map'
};

// Which of two opposite actions wins: the one pressed last. Returns 1, -1 or 0.
function getDirection(actions, positive, negative) {
  return Math.sign(actions.lastIndexOf(positive) - actions.lastIndexOf(negative));
}

// Driving with the keyboard. `onHorn`, `onTrick`, `onFlash`, `onWipe`, `onView` and `onMap` are called once per
// press. It starts switched off, so keys typed into a menu do not drive.
export function createKeyboard({ onHorn, onTrick, onFlash, onWipe, onView, onMap }) {
  const onPress = {
    horn: onHorn,
    trick: onTrick,
    flash: onFlash,
    wipe: onWipe,
    view: onView,
    map: onMap
  };
  const pressed = new Set();
  let isEnabled = false;
  // Oldest press first.
  const getActions = () => [...pressed].map((code) => KEY_ACTIONS[code]);

  window.addEventListener('keydown', (event) => {
    const action = KEY_ACTIONS[event.code];
    // Shortcuts such as Ctrl+D belong to the browser.
    if (!isEnabled || !action || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (!event.repeat) onPress[action]?.();
    pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  // Keyup never arrives if focus is lost mid-press, which would leave the key stuck.
  window.addEventListener('blur', () => pressed.clear());
  window.addEventListener('contextmenu', () => pressed.clear());

  return {
    read() {
      const actions = getActions();
      return {
        throttle: getDirection(actions, 'forward', 'back'),
        brake: actions.includes('brake') ? 1 : 0,
        steer: getDirection(actions, 'left', 'right')
      };
    },
    setEnabled(isOn) {
      isEnabled = isOn;
      pressed.clear();
    }
  };
}
