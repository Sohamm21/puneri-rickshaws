import { MATCH } from '../../shared/config.js';

// The large words and numbers over the street at the end of a match in a room.

const WARNING_TIME = 2600;
const COUNT_TIME = 1100;

// `show` takes what countdown.js reads from the clock, and `hide` clears it away at once.
export function createCountdownOverlay() {
  const overlay = document.getElementById('countdown');
  const number = document.getElementById('countdown-number');
  const words = document.getElementById('countdown-words');
  let timer = null;

  function hide() {
    clearTimeout(timer);
    overlay.hidden = true;
  }

  function show({ warning, count }) {
    clearTimeout(timer);
    overlay.classList.toggle('is-last', count <= MATCH.countdown.lastTicks);
    number.textContent = warning ?? count;
    words.textContent = warning ? 'seconds left' : '';
    overlay.hidden = false;
    // Only transform and opacity move, so that driving stays smooth.
    number.getAnimations().forEach((animation) => animation.cancel());
    number.animate(
      [
        { transform: 'scale(1.35)', opacity: 0 },
        { transform: 'none', opacity: 1, offset: 0.18 },
        { transform: 'none', opacity: 1, offset: 0.7 },
        { transform: 'none', opacity: warning ? 1 : 0.35 }
      ],
      { duration: warning ? 600 : 1000, easing: 'ease-out' }
    );
    timer = setTimeout(hide, warning ? WARNING_TIME : COUNT_TIME);
  }

  return { show, hide };
}
