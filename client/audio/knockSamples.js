// Adds one knock to `samples` from `start` seconds on. Its sound is made of `tones`, such as hollow
// panels, which each have a { count, lowest, highest, decay, volume }, the `crunch` of cracking
// plastic { smoothing, volume, decay } and a thud { pitch, decay }.
export function addKnock(
  samples,
  sampleRate,
  { start, loudness, thud },
  { tones, crunch: crunchSound, thud: thudSound },
  random
) {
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

  for (const { count, lowest, highest, decay, volume } of tones) {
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
  addLayer(crunchSound.decay, () => {
    // Smoothed, because raw noise would hiss.
    crunch += (random() * 2 - 1 - crunch) * crunchSound.smoothing;
    return crunch * crunchSound.volume;
  });
  addLayer(
    thudSound.decay,
    (time) => Math.sin(2 * Math.PI * thudSound.pitch * time) * thud
  );
}

// Makes samples as loud as they can be, and lets them end in silence.
export function finishSamples(samples) {
  const peak = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  const fadeFrom = samples.length * 0.8;
  return samples.map((sample, i) => {
    const fade = Math.min(1, (samples.length - i) / (samples.length - fadeFrom));
    return (sample / peak) * fade;
  });
}
