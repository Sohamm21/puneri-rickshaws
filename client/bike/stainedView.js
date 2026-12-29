import { GUTKA } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';

const { stain: STAIN } = GUTKA;

// How long the gutka that hit a biker stays on their view, and what wiping does about it. It only does the sums:
// client/ui/gutkaStain.js draws it.
export function createStainedView() {
  let age = Infinity;
  let wipes = 0;

  const isOn = () => age < STAIN.time;

  // Gutka lands on it. Whatever was there is covered.
  function start() {
    age = 0;
    wipes = 0;
  }

  // The hand goes over it once. The last time only a thin film is left, which goes quickly.
  function wipe() {
    if (!isOn() || wipes >= STAIN.wipes) return false;
    wipes++;
    if (wipes === STAIN.wipes) age = Math.max(age, STAIN.time - STAIN.wipeTime * 2);
    return true;
  }

  // How well it can still be seen, from 0 to 1. It dries and falls off at the end.
  function getShare() {
    return isOn() ? clamp((STAIN.time - age) / STAIN.fadeTime, 0, 1) : 0;
  }

  return {
    start,
    wipe,
    isOn,
    getShare,
    update: (dt) => (age += dt),
    reset: () => (age = Infinity)
  };
}
