import { lerp } from '../../shared/math.js';
import { createRandom } from '../../shared/random.js';
import { getAudioContext } from './audioContext.js';

const LENGTH = 0.9;
const VARIANTS = 4;
// Half the usual rate is enough for these pitches, and takes half the time to make.
const SAMPLE_RATE = 22050;
const SEED = 31;
// A falling row makes many knocks at once. Closer together than this they would only be noise.
const LEAST_GAP = 0.045;
const VOLUME = { least: 0.12, most: 0.75 };
// Scooters are mostly plastic panels, which knock dully and hardly ring at all.
const PANELS = { count: 9, lowest: 170, highest: 1300, decay: 0.022, volume: 0.24 };
// The stand and levers add only a hint of metal.
const METAL = { count: 3, lowest: 1500, highest: 2900, decay: 0.03, volume: 0.035 };
const CRUNCH = { smoothing: 0.18, volume: 2.2, decay: 0.045 };
const THUD = { pitch: 75, decay: 0.075 };
// Seconds after the first knock at which mirrors, levers and the stand rattle on the road.
const RATTLE_TIMES = [0, 0.07, 0.16, 0.3];

// Adds one knock to `samples` from `start` seconds on: hollow panels, a little metal, cracking plastic and a thud.
function addKnock(samples, sampleRate, { start, loudness, thud }, random) {
  const first = Math.floor(start * sampleRate);
  // Adds `getSound(time)` until it has died away, which is long before the end.
  function addLayer(decay, getSound) {
    const last = Math.min(samples.length, first + decay * 6 * sampleRate);
    for (let i = first; i < last; i++) {
      const time = Math.max(0, i / sampleRate - start);
      const fade = Math.exp(-time / decay) * Math.min(1, time / 0.0015);
      samples[i] += getSound(time) * fade * loudness;
    }
  }

  for (const { count, lowest, highest, decay, volume } of [PANELS, METAL]) {
    for (let i = 0; i < count; i++) {
      // Pitches that do not fit together, unlike those of a bell.
      const pitch = lowest * (highest / lowest) ** random();
      const phase = random() * Math.PI * 2;
      addLayer(
        decay * (0.7 + random() * 0.6),
        (time) => Math.sin(2 * Math.PI * pitch * time + phase) * volume
      );
    }
  }
  let crunch = 0;
  addLayer(CRUNCH.decay, () => {
    // Smoothed, because raw noise would hiss.
    crunch += (random() * 2 - 1 - crunch) * CRUNCH.smoothing;
    return crunch * CRUNCH.volume;
  });
  addLayer(THUD.decay, (time) => Math.sin(2 * Math.PI * THUD.pitch * time) * thud);
}

// One whole fall as samples between -1 and 1: a hard knock and a few weaker ones after it.
export function createCrashSamples(sampleRate, random) {
  const samples = new Float32Array(Math.round(LENGTH * sampleRate));
  RATTLE_TIMES.forEach((time, i) => {
    const start = time * (0.8 + random() * 0.4);
    const loudness = i === 0 ? 1 : (0.5 / i) * (0.6 + random() * 0.6);
    addKnock(samples, sampleRate, { start, loudness, thud: i === 0 ? 1 : 0.15 }, random);
  });
  const peak = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  const fadeFrom = samples.length * 0.8;
  return samples.map((sample, i) => {
    const fade = Math.min(1, (samples.length - i) / (samples.length - fadeFrom));
    return (sample / peak) * fade;
  });
}

// The clatter of scooters being hit and falling on the road.
export function createCrashSound() {
  let clatters = null;
  let lastTime = -Infinity;

  // Makes the sounds ahead of time, so the first crash does not hold up the game.
  function prepare() {
    if (clatters) return;
    const context = getAudioContext();
    const random = createRandom(SEED);
    clatters = Array.from({ length: VARIANTS }, () => {
      const samples = createCrashSamples(SAMPLE_RATE, random);
      const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      return buffer;
    });
  }

  // `strength` is from 0 for a light knock to 1 for a hard one.
  function play(strength) {
    prepare();
    const context = getAudioContext();
    const now = context.currentTime;
    if (now - lastTime < LEAST_GAP) return;
    lastTime = now;
    const source = context.createBufferSource();
    source.buffer = clatters[Math.floor(Math.random() * clatters.length)];
    // Hard knocks sound lower, and no two are the same.
    source.playbackRate.value = lerp(1.02, 0.8, strength) * (0.92 + Math.random() * 0.16);
    const loudness = context.createGain();
    loudness.gain.value = lerp(VOLUME.least, VOLUME.most, strength);
    source.connect(loudness).connect(context.destination);
    source.start(now);
  }

  return { play, prepare };
}
