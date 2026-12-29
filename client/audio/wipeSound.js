import { getAudioContext, getAudioOutput } from './audioContext.js';

const LENGTH = 0.17;
const VOLUME = 0.22;

// A wet glove that squeaks over a visor.
export function playWipeSound() {
  const context = getAudioContext();
  const now = context.currentTime;
  const { sampleRate } = context;
  const rubbing = context.createBuffer(1, LENGTH * sampleRate, sampleRate);
  const samples = rubbing.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = rubbing;
  const glass = context.createBiquadFilter();
  glass.type = 'bandpass';
  glass.Q.value = 5;
  glass.frequency.setValueAtTime(900, now);
  glass.frequency.exponentialRampToValueAtTime(2100, now + LENGTH);
  const loudness = context.createGain();
  loudness.gain.setValueAtTime(0, now);
  loudness.gain.linearRampToValueAtTime(VOLUME, now + 0.03);
  loudness.gain.linearRampToValueAtTime(0, now + LENGTH);
  source.connect(glass).connect(loudness).connect(getAudioOutput());
  source.start(now);
}
