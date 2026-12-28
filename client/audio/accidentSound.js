import { TRAFFIC } from '../../shared/config.js';
import { createKnockPlayer } from './knockPlayer.js';
import { addKnock, finishSamples } from './knockSamples.js';

const VOLUME = { least: 0.35, most: 1 };
// Sheet metal gives way with a dull boom, not a ring.
const SHEETS = { count: 8, lowest: 90, highest: 620, decay: 0.045, volume: 0.24 };
const PLASTIC = { count: 6, lowest: 380, highest: 1500, decay: 0.02, volume: 0.12 };
const CRUNCH = { smoothing: 0.2, volume: 2.4, decay: 0.075 };
const VEHICLE = {
  length: 0.8,
  material: {
    tones: [SHEETS, PLASTIC],
    crunch: CRUNCH,
    thud: { pitch: 58, decay: 0.12 }
  },
  // Seconds after the hit at which bumpers, glass and doors give way or shake.
  knocks: [
    { time: 0, loudness: 1, thud: 1.2 },
    { time: 0.05, loudness: 0.5, thud: 0.2 },
    { time: 0.13, loudness: 0.22, thud: 0 },
    { time: 0.24, loudness: 0.1, thud: 0 }
  ],
  scrape: null
};
const SCOOTER = {
  length: 1.7,
  material: {
    tones: [{ ...SHEETS, volume: 0.12 }, PLASTIC],
    crunch: { ...CRUNCH, decay: 0.05 },
    thud: { pitch: 72, decay: 0.09 }
  },
  knocks: [
    { time: 0, loudness: 1, thud: 1 },
    { time: 0.07, loudness: 0.35, thud: 0.1 }
  ],
  // Plastic panels grinding over the tar until the scooter has stopped.
  scrape: { from: 0.38, fadeIn: 0.09, decay: 0.42, volume: 0.6, smoothing: 0.3 }
};

// Adds the grinding of something that slides over the road and slows down.
function addScrape(
  samples,
  sampleRate,
  { from, fadeIn, decay, volume, smoothing },
  random
) {
  let soft = 0;
  let deep = 0;
  let roughness = 1;
  for (let i = Math.floor(from * sampleRate); i < samples.length; i++) {
    const time = i / sampleRate - from;
    soft += (random() * 2 - 1 - soft) * smoothing;
    // Without its lowest part it would rumble like wind.
    deep += (soft - deep) * 0.05;
    // It catches on the road unevenly, a few dozen times a second.
    if (i % Math.round(sampleRate / 45) === 0) roughness = 0.45 + random() * 0.75;
    const fade = Math.min(1, time / fadeIn) * Math.exp(-time / decay);
    samples[i] += (soft - deep) * roughness * fade * volume;
  }
}

// One accident as samples between -1 and 1, with a scooter or with anything bigger.
export function createAccidentSamples(sampleRate, random, { isScooter }) {
  const { length, material, knocks, scrape } = isScooter ? SCOOTER : VEHICLE;
  const samples = new Float32Array(Math.round(length * sampleRate));
  for (const { time, loudness, thud } of knocks) {
    const start = time * (0.8 + random() * 0.4);
    addKnock(samples, sampleRate, { start, loudness, thud }, material, random);
  }
  if (scrape) addScrape(samples, sampleRate, scrape, random);
  return finishSamples(samples);
}

// The bang of the rickshaw and a vehicle running into each other.
export function createAccidentSound() {
  const [scooter, vehicle] = [true, false].map((isScooter, i) =>
    createKnockPlayer({
      createSamples: (sampleRate, random) =>
        createAccidentSamples(sampleRate, random, { isScooter }),
      seed: 71 + i,
      volume: VOLUME
    })
  );

  // Takes the `kind` of vehicle and how hard it is, from 0 to 1.
  function play({ kind, hardness }) {
    (TRAFFIC.kinds[kind].isTwoWheeler ? scooter : vehicle).play(hardness);
  }

  function prepare() {
    scooter.prepare();
    vehicle.prepare();
  }

  return { play, prepare };
}
