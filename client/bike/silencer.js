import { BACKFIRE } from '../../shared/config.js';

// How hot the silencer of the bike is. After a few bangs it is too hot, and has to cool down completely.
export function createSilencer() {
  let heat = 0;
  let isTooHot = false;
  let sinceBang = Infinity;

  // Lets it bang, and returns whether it did.
  function bang() {
    if (isTooHot || sinceBang < BACKFIRE.pause) return false;
    sinceBang = 0;
    heat = Math.min(1, heat + 1 / BACKFIRE.bangs);
    // It cools a little between two bangs, so it never quite gets to the top.
    isTooHot = heat > 1 - 0.5 / BACKFIRE.bangs;
    return true;
  }

  function update(dt) {
    sinceBang += dt;
    heat = Math.max(0, heat - dt / BACKFIRE.coolingTime);
    if (heat === 0) isTooHot = false;
  }

  function reset() {
    heat = 0;
    isTooHot = false;
    sinceBang = Infinity;
  }

  // From 0 for cold to 1 for glowing.
  return { bang, update, reset, getHeat: () => heat };
}
