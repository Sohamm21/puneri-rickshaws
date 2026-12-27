import { getAudioContext } from './audioContext.js';

// Which part of each recording is the horn, in seconds, and how much louder to play it so that
// all horns sound about equally loud. The files are in public/sounds/horns, named after the horn.
// They are not in git, because their licences are unknown. Without them the horns are silent.
export const RECORDINGS = {
  trumpet: { from: 0, to: 1.92, volume: 0.85 },
  truck: { from: 0.1, to: 2.6, volume: 0.85 },
  funny: { from: 0, to: 1.1, volume: 0.55 },
  meme: { from: 0.1, to: 2.8, volume: 1.9 },
  // The first of several lines in the recording.
  hato: { from: 1.05, to: 2.45, volume: 1.4 },
  chal: { from: 0.48, to: 2.5, volume: 1.1 }
};
const FADE = 0.03;

// Plays recorded horns. Each file is only fetched when somebody uses that horn.
export function createHornRecordings() {
  const loading = new Map();

  async function fetchRecording(hornId) {
    const response = await fetch(`/sounds/horns/${hornId}.mp3`);
    return getAudioContext().decodeAudioData(await response.arrayBuffer());
  }

  // Fetches a horn once. Later calls get the same recording.
  function load(hornId) {
    if (!loading.has(hornId)) loading.set(hornId, fetchRecording(hornId));
    return loading.get(hornId);
  }

  // Starts the horn and returns a function that cuts it short.
  async function play(hornId) {
    const recording = await load(hornId);
    const context = getAudioContext();
    const { from, to, volume } = RECORDINGS[hornId];
    const now = context.currentTime;
    const end = now + to - from;
    const loudness = context.createGain();
    loudness.gain.setValueAtTime(volume, now);
    // The cut may fall in the middle of a sound, which would click.
    loudness.gain.setValueAtTime(volume, end - FADE);
    loudness.gain.linearRampToValueAtTime(0, end);
    loudness.connect(context.destination);
    const horn = context.createBufferSource();
    horn.buffer = recording;
    horn.connect(loudness);
    horn.start(now, from, to - from);
    return () => horn.stop();
  }

  return { load, play };
}
