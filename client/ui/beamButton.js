import { UPPER_BEAM } from '../../shared/config.js';
import { createBeamLamp } from '../../shared/upperBeam.js';

// The lamp behind the upper beam, for the key as well, and the ring on the button that fills up while it needs a pause.
// `onBlown` is called when the bulb has blown, right after its last flash.
export function createBeamButton({ onBlown }) {
  const button = document.getElementById('touch-beam');
  const ring = button.querySelector('.beam-ring circle');
  let lamp = createBeamLamp();
  let filling = null;
  let blowTimer = null;

  function showReady() {
    button.classList.remove('is-cooling', 'is-blown');
  }

  // Puts in a new lamp, as at the start of a match.
  function reset() {
    lamp = createBeamLamp();
    clearTimeout(blowTimer);
    filling?.cancel();
    filling = null;
    showReady();
  }

  // Uses the lamp, which has to be ready. `now` is in seconds.
  function use(now) {
    const { wait, isBlown } = lamp.flash(now);
    button.classList.add('is-cooling');
    button.classList.toggle('is-blown', isBlown);
    filling = ring.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: wait * 1000
    });
    filling.onfinish = showReady;
    if (isBlown) blowTimer = setTimeout(onBlown, UPPER_BEAM.time * 1000);
  }

  return { isReady: (now) => lamp.isReady(now), use, reset };
}
