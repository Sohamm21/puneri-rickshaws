import { createKnockPlayer } from './knockPlayer.js';
import { addKnock, finishSamples } from './knockSamples.js';

const LENGTH = 0.9;
const SEED = 31;
const VOLUME = { least: 0.12, most: 0.75 };
// Scooters are mostly plastic panels, which knock dully and hardly ring at all.
const PANELS = { count: 9, lowest: 170, highest: 1300, decay: 0.022, volume: 0.24 };
// The stand and levers add only a hint of metal.
const METAL = { count: 3, lowest: 1500, highest: 2900, decay: 0.03, volume: 0.035 };
const CRUNCH = { smoothing: 0.18, volume: 2.2, decay: 0.045 };
const THUD = { pitch: 75, decay: 0.075 };
const SCOOTER = { tones: [PANELS, METAL], crunch: CRUNCH, thud: THUD };
// Seconds after the first knock at which mirrors, levers and the stand rattle on the road.
const RATTLE_TIMES = [0, 0.07, 0.16, 0.3];

// One whole fall as samples between -1 and 1: a hard knock and a few weaker ones after it.
export function createCrashSamples(sampleRate, random) {
  const samples = new Float32Array(Math.round(LENGTH * sampleRate));
  RATTLE_TIMES.forEach((time, i) => {
    const start = time * (0.8 + random() * 0.4);
    const loudness = i === 0 ? 1 : (0.5 / i) * (0.6 + random() * 0.6);
    const knock = { start, loudness, thud: i === 0 ? 1 : 0.15 };
    addKnock(samples, sampleRate, knock, SCOOTER, random);
  });
  return finishSamples(samples);
}

// The clatter of scooters being hit and falling on the road.
export function createCrashSound() {
  return createKnockPlayer({
    createSamples: createCrashSamples,
    seed: SEED,
    volume: VOLUME
  });
}
