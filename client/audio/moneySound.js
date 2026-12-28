import { getAudioContext, getAudioOutput } from './audioContext.js';

// Coins on coins: when each one sounds in seconds, and how high.
const COINS = [
  [0, 1760],
  [0.07, 2350],
  [0.16, 2790]
];
const RING_TIME = 0.35;
const VOLUME = 0.12;

// A few coins that drop into the driver's hand.
export function playMoneySound() {
  const context = getAudioContext();
  for (const [delay, pitch] of COINS) {
    const start = context.currentTime + delay;
    const coin = context.createOscillator();
    coin.type = 'triangle';
    coin.frequency.value = pitch;
    const loudness = context.createGain();
    loudness.gain.setValueAtTime(0, start);
    loudness.gain.linearRampToValueAtTime(VOLUME, start + 0.004);
    loudness.gain.exponentialRampToValueAtTime(0.001, start + RING_TIME);
    coin.connect(loudness).connect(getAudioOutput());
    coin.start(start);
    coin.stop(start + RING_TIME);
  }
}
