import { RICKSHAW } from '../../shared/config.js';

const { hornPress: PRESS } = RICKSHAW;
// The button goes in only during the last part of the way of the thumb, when it is touched.
const TOUCH = 0.8;

// The driver's thumb going to the horn button, holding it in for a moment and going back.
export function createHornPress() {
  let reach = 0;
  let holdLeft = 0;

  // Honks. Doing it again keeps the thumb where it is.
  function start() {
    holdLeft = PRESS.hold;
  }

  // Moves on by `dt` seconds. Returns how far the thumb has reached and how far the button is in,
  // both from 0 to 1.
  function update(dt) {
    if (holdLeft > 0) {
      reach = Math.min(1, reach + dt / PRESS.reach);
      if (reach === 1) holdLeft -= dt;
    } else {
      reach = Math.max(0, reach - dt / PRESS.back);
    }
    return { reach, press: Math.max(0, (reach - TOUCH) / (1 - TOUCH)) };
  }

  return { start, update };
}
