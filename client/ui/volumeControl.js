import { isSilent, toggleMute } from '../soundSettings.js';

// Whether a key press belongs to a field that is being typed in.
function isTyping({ target }) {
  return target instanceof HTMLInputElement && target.type !== 'range';
}

// The speaker button and its slider, on every screen. M does the same as the button. `onChange`
// gets { level, isMuted } after every change.
export function createVolumeControl({ sound, onChange }) {
  const button = document.getElementById('mute');
  const slider = document.getElementById('volume');
  let current = sound;

  // Shows the current volume. A muted slider stands at zero.
  function show() {
    const silent = isSilent(current);
    button.setAttribute('aria-pressed', String(silent));
    slider.value = String(silent ? 0 : Math.round(current.level * 100));
    slider.style.setProperty('--filled', `${slider.value}%`);
  }

  function change(next) {
    current = next;
    show();
    onChange(current);
  }

  button.addEventListener('click', () => change(toggleMute(current)));
  slider.addEventListener('input', () =>
    change({ level: Number(slider.value) / 100, isMuted: false })
  );
  // After a click or a drag, the arrow keys and the space bar have to drive again.
  for (const control of [button, slider]) {
    control.addEventListener('pointerup', () => setTimeout(() => control.blur()));
  }
  window.addEventListener('keydown', (event) => {
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (event.code !== 'KeyM' || event.repeat || isShortcut || isTyping(event)) return;
    change(toggleMute(current));
  });
  show();
}
