import { createKnockPlayer } from './knockPlayer.js';

const LENGTH = 0.9;
const SEED = 77;
const VOLUME = { least: 0.7, most: 1 };
// The crack at the end of the pipe, which is over at once.
const CRACK = { decay: 0.012, volume: 1.6 };
// Hot gas that rushes out after it.
const ROAR = { smoothing: 0.16, decay: 0.07, volume: 2.6 };
const BOOM = { from: 170, to: 62, drop: 0.03, decay: 0.09, volume: 1.1 };
// "Phat, phat": what is left in the pipe goes off a moment later.
const POPS = { times: [0.13, 0.21, 0.34], decay: 0.014, smoothing: 0.35, volume: 0.9 };
// The houses across the road send it back.
const ECHO = { delay: 0.12, share: 0.22 };

// A misfiring silencer, as samples between -1 and 1.
export function createBackfireSamples(sampleRate, random) {
  const samples = new Float32Array(Math.round(LENGTH * sampleRate));
  const pops = POPS.times.map((time, i) => ({
    start: time * (0.85 + random() * 0.3),
    volume: (POPS.volume * (0.7 + random() * 0.3)) / (i + 1)
  }));
  const echoDelay = Math.round(ECHO.delay * sampleRate);
  let roar = 0;
  let rasp = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const noise = random() * 2 - 1;
    // Smoothed, because raw noise would hiss.
    roar += (noise - roar) * ROAR.smoothing;
    rasp += (noise - rasp) * POPS.smoothing;
    const turns =
      BOOM.to * time +
      (BOOM.from - BOOM.to) * BOOM.drop * (1 - Math.exp(-time / BOOM.drop));
    let sound =
      noise * CRACK.volume * Math.exp(-time / CRACK.decay) +
      roar * ROAR.volume * Math.exp(-time / ROAR.decay) +
      Math.sin(2 * Math.PI * turns) * BOOM.volume * Math.exp(-time / BOOM.decay);
    for (const { start, volume } of pops) {
      if (time >= start)
        sound += rasp * 2 * volume * Math.exp(-(time - start) / POPS.decay);
    }
    // Pressed together, as a small microphone would record it.
    sound = Math.tanh(sound * 1.4);
    if (i >= echoDelay) sound += samples[i - echoDelay] * ECHO.share;
    samples[i] = sound * Math.min(1, time / 0.001) * (1 - time / LENGTH);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return samples.map((sample) => sample / peak);
}

// The bang of the bike's silencer. `play` takes how hot it is, from 0 to 1, because it gets deeper.
export function createBackfireSound() {
  return createKnockPlayer({
    createSamples: createBackfireSamples,
    seed: SEED,
    volume: VOLUME
  });
}
