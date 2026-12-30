import { getAudioContext, getAudioOutput } from './audioContext.js';

// A wooden knock, as from a large clock. The last seconds knock higher and louder.
const KNOCKS = {
  usual: { pitch: 880, volume: 0.22 },
  last: { pitch: 1320, volume: 0.32 }
};
const FADE = 0.09;
// The second tone that makes it wood and not a beep, and how much of it.
const WOOD = { pitch: 2.76, share: 0.35 };

// One tick of the clock at the end of a match.
export function playTick(isLast = false) {
  const { pitch, volume } = isLast ? KNOCKS.last : KNOCKS.usual;
  const context = getAudioContext();
  const start = context.currentTime;
  for (const [times, share] of [
    [1, 1],
    [WOOD.pitch, WOOD.share]
  ]) {
    const tone = context.createOscillator();
    tone.frequency.setValueAtTime(pitch * times * 1.25, start);
    tone.frequency.exponentialRampToValueAtTime(pitch * times, start + 0.012);
    const loudness = context.createGain();
    loudness.gain.setValueAtTime(0, start);
    loudness.gain.linearRampToValueAtTime(volume * share, start + 0.002);
    loudness.gain.exponentialRampToValueAtTime(0.0005, start + FADE);
    tone.connect(loudness).connect(getAudioOutput());
    tone.start(start);
    tone.stop(start + FADE);
  }
}
