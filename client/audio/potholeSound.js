import { createKnockPlayer } from './knockPlayer.js';

const LENGTH = 0.55;
const SEED = 52;
const VOLUME = { least: 0.15, most: 0.8 };
// The body booms when the springs hit their stops. The higher tone is for small phone speakers.
const BOOM = [
  { from: 105, to: 52, decay: 0.085, volume: 1 },
  { from: 210, to: 130, decay: 0.05, volume: 0.45 }
];
const PITCH_DROP = 0.04;
// The tyre slaps against the edge of the hole.
const SLAP = { smoothing: 0.22, decay: 0.022, volume: 1.5 };
// Then the seat, the meter and the doors shake.
const RATTLE = { times: [0.06, 0.115, 0.19], lowest: 260, highest: 820, decay: 0.018 };

// One wheel hitting a pothole, as samples between -1 and 1.
export function createPotholeSamples(sampleRate, random) {
  const samples = new Float32Array(Math.round(LENGTH * sampleRate));
  const rattles = RATTLE.times.map((time, i) => ({
    start: time * (0.85 + random() * 0.3),
    pitch: RATTLE.lowest * (RATTLE.highest / RATTLE.lowest) ** random(),
    volume: 0.22 / (i + 1)
  }));
  let slap = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    // Smoothed, because raw noise would hiss.
    slap += (random() * 2 - 1 - slap) * SLAP.smoothing;
    let sound = slap * SLAP.volume * Math.exp(-time / SLAP.decay);
    for (const { from, to, decay, volume } of BOOM) {
      const turns =
        to * time + (from - to) * PITCH_DROP * (1 - Math.exp(-time / PITCH_DROP));
      sound += Math.sin(2 * Math.PI * turns) * volume * Math.exp(-time / decay);
    }
    for (const { start, pitch, volume } of rattles) {
      const since = time - start;
      if (since < 0) continue;
      sound +=
        Math.sin(2 * Math.PI * pitch * since) * volume * Math.exp(-since / RATTLE.decay);
    }
    samples[i] = sound * Math.min(1, time / 0.002) * (1 - time / LENGTH);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return samples.map((sample) => sample / peak);
}

// The thump of the rickshaw's wheels in potholes. `play` takes how hard it is, from 0 to 1.
export function createPotholeSound() {
  return createKnockPlayer({
    createSamples: createPotholeSamples,
    seed: SEED,
    volume: VOLUME
  });
}
