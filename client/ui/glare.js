import { UPPER_BEAM } from '../../shared/config.js';

// Seconds until the glare is at its strongest. Light is there at once, only without a hard jump.
const RISE_TIME = 0.1;
// What is left of it just before it fades, because eyes get used to light.
const LATE_SHARE = 0.85;

// The upper beam of a rival in the eyes of the player, over the street and below all that has to be read. It comes and
// goes once and never flickers, and the browser runs it without any work for each frame.
export function createGlare() {
  const box = document.getElementById('glare');
  let animation = null;

  function reset() {
    animation?.cancel();
    animation = null;
    box.hidden = true;
  }

  // The light comes from a `side` of shared/upperBeam.js, and is stronger `inEvening`.
  function start(side, inEvening) {
    reset();
    const { time, strength } = UPPER_BEAM[side];
    const { fadeTime, dayShare } = UPPER_BEAM.glare;
    const most = strength * (inEvening ? 1 : dayShare);
    box.dataset.side = side;
    box.hidden = false;
    animation = box.animate(
      [
        { opacity: 0, offset: 0 },
        { opacity: most, offset: RISE_TIME / time },
        {
          opacity: most * LATE_SHARE,
          offset: 1 - fadeTime / time,
          easing: 'ease-in-out'
        },
        { opacity: 0, offset: 1 }
      ],
      { duration: time * 1000, fill: 'both' }
    );
    animation.onfinish = reset;
  }

  return { start, reset };
}
