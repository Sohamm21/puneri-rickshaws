import { getAudioContext, getAudioOutput } from './audioContext.js';

const LENGTH = 0.2;
const VOLUME = 0.5;

// A short "thoo": a puff of breath that starts bright and quickly turns dull. `share` is how loud it is, from 0 to 1.
export function playSpitSound(share = 1) {
  if (share <= 0) return;
  const context = getAudioContext();
  const now = context.currentTime;
  const { sampleRate } = context;
  const breath = context.createBuffer(1, LENGTH * sampleRate, sampleRate);
  const samples = breath.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  const source = context.createBufferSource();
  source.buffer = breath;
  const mouth = context.createBiquadFilter();
  mouth.type = 'bandpass';
  mouth.Q.value = 1.1;
  mouth.frequency.setValueAtTime(2400, now);
  mouth.frequency.exponentialRampToValueAtTime(500, now + LENGTH);
  const loudness = context.createGain();
  loudness.gain.setValueAtTime(0, now);
  loudness.gain.linearRampToValueAtTime(VOLUME * share, now + 0.015);
  loudness.gain.exponentialRampToValueAtTime(0.001 * share, now + LENGTH);
  source.connect(mouth).connect(loudness).connect(getAudioOutput());
  source.start(now);
}
