// What leaving costs. Nobody gets back into a room once its match runs.
function getQuestion(isAlone) {
  return isAlone
    ? 'Leave? You lose your trip and your money.'
    : 'Leave? You lose your trip and cannot come back into this match.';
}

// The settings button while driving, also Esc, and its panel with the sound, the keys and the way out. The match
// goes on behind it, so all keys for driving keep working. `isAlone` says whether somebody practises without a
// room, and `onLeave` is called once the player has confirmed it. The sound itself is up to volumeControl.js.
export function createSettingsPanel({ isAlone, onLeave }) {
  const find = (id) => document.getElementById(id);
  const box = find('settings');
  const button = find('settings-button');
  const panel = find('settings-panel');
  const leaveButton = find('settings-leave');
  const stayButton = find('settings-stay');
  const ask = find('settings-ask');

  // Shows the question before leaving, or the button that leads to it.
  function setAsking(isAsking) {
    leaveButton.hidden = isAsking;
    ask.hidden = !isAsking;
    if (isAsking) find('settings-question').textContent = getQuestion(isAlone());
  }

  // Opens or closes the panel, always without an old question.
  function setOpen(isOpen) {
    panel.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
    setAsking(false);
  }

  const toggle = () => setOpen(panel.hidden);

  button.addEventListener('click', toggle);
  leaveButton.addEventListener('click', ({ detail }) => {
    setAsking(true);
    // Pressed with Enter and not with the mouse. "Stay" is the safe answer.
    if (detail === 0) stayButton.focus();
  });
  stayButton.addEventListener('click', ({ detail }) => {
    setAsking(false);
    if (detail === 0) leaveButton.focus();
  });
  find('settings-go').addEventListener('click', () => {
    setOpen(false);
    onLeave();
  });

  // A click must not give a button the focus. The slider needs it while it is dragged.
  box.addEventListener('pointerdown', (event) => {
    if (event.target.type !== 'range') event.preventDefault();
  });
  // The space bar drifts, and never presses a button that somebody reached with Tab. Enter does.
  for (const type of ['keydown', 'keyup']) {
    box.addEventListener(type, (event) => {
      if (event.code === 'Space') event.preventDefault();
    });
  }

  window.addEventListener('keydown', (event) => {
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (box.hidden || event.code !== 'Escape' || event.repeat || isShortcut) return;
    // The same press may have closed the chat menu, which listens on the page too.
    if (!event.defaultPrevented) toggle();
  });
  window.addEventListener(
    'pointerdown',
    ({ target }) => {
      if (!box.contains(target)) setOpen(false);
    },
    true
  );

  return {
    close: () => setOpen(false),
    setVisible(isVisible) {
      box.hidden = !isVisible;
      if (!isVisible) setOpen(false);
    }
  };
}
