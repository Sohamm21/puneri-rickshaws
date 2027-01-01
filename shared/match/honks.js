import { HONKING } from '../config.js';

// What a match remembers of the horn of one driver. Times are seconds on the clock of the match.
export function createHornMemory() {
  let times = [];
  return {
    // Notes a honk at the time `now`. Returns whether it is one too many for the passenger in the back.
    isTooMuch(now) {
      times = [...times.filter((time) => now - time < HONKING.window), now];
      return times.length > HONKING.free;
    }
  };
}

// Whether the passenger of a `trip` minds a honk at the time `now`, because they have had a moment of peace since the
// last one. Notes it if so.
export function isHonkMinded(trip, now) {
  if (now - (trip.honkedAt ?? -Infinity) < HONKING.pause) return false;
  trip.honkedAt = now;
  return true;
}

// Whether it is time to tell the drivers again that the passenger of a `trip` minds the horn.
export function isHonkNews(trip, now) {
  if (now - (trip.honkToldAt ?? -Infinity) < HONKING.tellPause) return false;
  trip.honkToldAt = now;
  return true;
}
