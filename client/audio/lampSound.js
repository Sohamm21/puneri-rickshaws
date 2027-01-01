import { createKnockPlayer } from './knockPlayer.js';
import { addKnock, finishSamples } from './knockSamples.js';

// The switch of the upper beam: a small plastic click, and a second one as it springs back.
const SWITCH = {
  length: 0.16,
  material: {
    tones: [{ count: 4, lowest: 1500, highest: 3800, decay: 0.006, volume: 0.3 }],
    crunch: { smoothing: 0.6, volume: 0.5, decay: 0.004 },
    thud: { pitch: 210, decay: 0.01 }
  },
  knocks: [
    { start: 0, loudness: 1, thud: 0.3 },
    { start: 0.085, loudness: 0.7, thud: 0.2 }
  ]
};
// A bulb that blows: a dull pop, and the thin glass that rings after it.
const BULB = {
  length: 0.5,
  material: {
    tones: [{ count: 6, lowest: 2300, highest: 5200, decay: 0.05, volume: 0.1 }],
    crunch: { smoothing: 0.5, volume: 1.4, decay: 0.02 },
    thud: { pitch: 120, decay: 0.045 }
  },
  knocks: [
    { start: 0, loudness: 1, thud: 1 },
    { start: 0.07, loudness: 0.25, thud: 0 },
    { start: 0.15, loudness: 0.14, thud: 0 }
  ]
};

// Samples between -1 and 1 of a { length, material, knocks }.
function createSamples(sampleRate, random, { length, material, knocks }) {
  const samples = new Float32Array(Math.round(length * sampleRate));
  for (const knock of knocks) addKnock(samples, sampleRate, knock, material, random);
  return finishSamples(samples);
}

// The switch of the upper beam of this player, or from far away.
export const switchSound = createKnockPlayer({
  createSamples: (sampleRate, random) => createSamples(sampleRate, random, SWITCH),
  seed: 61,
  volume: { least: 0.35, most: 0.35 }
});

// The bulb of this player that blows.
export const bulbSound = createKnockPlayer({
  createSamples: (sampleRate, random) => createSamples(sampleRate, random, BULB),
  seed: 67,
  volume: { least: 0.6, most: 0.6 }
});
