// The introduction reel: its shots in order, each with how many beats of the music it lasts.
export const BEATS_PER_MINUTE = 130;
export const FRAME_RATE = 30;
// How many more pictures every clip has at its two ends, for the joins of join.js.
export const HANDLES = { before: 5, after: 8 };
export const REEL = [
  ['fcroad', 10],
  ['driftLong', 6],
  ['haggle', 10],
  ['steal', 9],
  ['race', 7],
  ['breaker', 4],
  ['pothole', 4],
  ['spitLong', 4],
  ['visor', 5],
  ['bang', 4],
  ['soot', 5],
  ['dropLong', 9],
  ['knockdownLong', 9],
  ['gap', 7],
  ['wave', 5],
  ['ending', 8]
];

const toPicture = (beat) => Math.round((beat * 60 * FRAME_RATE) / BEATS_PER_MINUTE);

// Where each shot begins and how many pictures it has, so that every cut falls on a beat, as { name, from, count }.
export function planReel(reel = REEL) {
  let beat = 0;
  return reel.map(([name, beats]) => {
    const from = toPicture(beat);
    beat += beats;
    return { name, from, count: toPicture(beat) - from };
  });
}
