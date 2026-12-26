const KEY_ACTIONS = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right'
};

export function createKeyboard() {
  const pressed = new Set();
  const isActive = (action) =>
    [...pressed].some((code) => KEY_ACTIONS[code] === action) ? 1 : 0;

  window.addEventListener('keydown', (event) => {
    if (!KEY_ACTIONS[event.code]) return;
    event.preventDefault();
    pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  // Keyup never arrives if focus is lost mid-press, which would leave the key stuck.
  window.addEventListener('blur', () => pressed.clear());

  return {
    read: () => ({
      throttle: isActive('forward') - isActive('back'),
      steer: isActive('left') - isActive('right')
    })
  };
}
