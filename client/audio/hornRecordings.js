// Which part of each recording is the horn, in seconds, and how much louder to play it so that
// all horns sound about equally loud. The files are in public/sounds/horns, named after the horn.
// Without its file a horn is silent.
export const RECORDINGS = {
  trumpet: { from: 0, to: 1.92, volume: 0.85 },
  chicken: { from: 0.25, to: 2.25, volume: 3.8 },
  funny: { from: 0, to: 1.1, volume: 0.55 },
  meme: { from: 0.1, to: 2.8, volume: 1.9 },
  // The first of several lines in the recording.
  hato: { from: 1.05, to: 2.45, volume: 1.4 },
  chal: { from: 0.48, to: 2.5, volume: 1.1 }
};
