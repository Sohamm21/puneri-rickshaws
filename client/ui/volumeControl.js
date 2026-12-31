import { isSilent, toggleMute } from '../soundSettings.js';

const BLINK = { duration: 300, iterations: 3 };

// Whether a key press belongs to a field that is being typed in.
function isTyping({ target }) {
  return target instanceof HTMLInputElement && target.type !== 'range';
}

// The speaker buttons, in the corner of the screen and in the settings, and the sliders in the settings. All of
// them always show the same. N does the same as the button. `onChange` gets { level, isMuted } after every change. Returns { remind }.
export function createVolumeControl({ sound, onChange }) {
  const buttons = [...document.querySelectorAll('.mute')];
  const sliders = [...document.querySelectorAll('.volume-slider')];
  let current = sound;

  // Shows the current volume. A muted slider stands at zero.
  function show() {
    const silent = isSilent(current);
    const percent = silent ? 0 : Math.round(current.level * 100);
    for (const button of buttons) button.setAttribute('aria-pressed', String(silent));
    for (const slider of sliders) {
      slider.value = String(percent);
      slider.style.setProperty('--filled', `${percent}%`);
    }
  }

  function change(next) {
    current = next;
    show();
    onChange(current);
  }

  for (const button of buttons) {
    button.addEventListener('click', () => change(toggleMute(current)));
  }
  for (const slider of sliders) {
    slider.addEventListener('input', () =>
      change({ level: Number(slider.value) / 100, isMuted: false })
    );
  }
  // After a click or a drag, the arrow keys and the space bar have to drive again.
  for (const control of [...buttons, ...sliders]) {
    control.addEventListener('pointerup', () => setTimeout(() => control.blur()));
  }
  window.addEventListener('keydown', (event) => {
    const isShortcut = event.ctrlKey || event.metaKey || event.altKey;
    if (event.code !== 'KeyN' || event.repeat || isShortcut || isTyping(event)) return;
    change(toggleMute(current));
  });
  show();

  return {
    // Lets the speaker buttons blink if nothing can be heard, for somebody who expects a sound now.
    remind() {
      if (!isSilent(current)) return;
      for (const button of buttons) button.animate([{}, { opacity: 0.2 }, {}], BLINK);
    }
  };
}
