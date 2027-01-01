import { createAccidentSamples } from '../../../../client/audio/accidentSound.js';
import { createBackfireSamples } from '../../../../client/audio/backfireSound.js';
import { createRandom } from '../../../../shared/random.js';
import { encodeMix, mixReel } from '../sound/mixing.js';

const RATE = 48_000;
const SAMPLE_RATE = 44_100;
const PEAK = 0.84;
// The engine of the bike in the sound of the first reel: at full throttle, and slow.
const FULL_THROTTLE = 39.75;
const SLOW_ENGINE = 40.7;

// Plays sounds of a `context` into `out`.
export function createPlayer(context, out) {
  const random = createRandom(9);

  // A volume that follows `points` [second, level].
  function createVolume(points) {
    const volume = context.createGain();
    volume.gain.setValueAtTime(0, 0);
    points.forEach(([second, level], i) => {
      if (i === 0) volume.gain.setValueAtTime(level, second);
      else volume.gain.linearRampToValueAtTime(level, second);
    });
    volume.connect(out);
    return volume;
  }

  function play(buffer, { at, from = 0, length, rate = 1, volume }) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(
      createVolume([
        [at, 0],
        [at + 0.012, volume],
        [Math.max(at + 0.02, at + length - 0.04), volume],
        [at + length, 0]
      ])
    );
    source.start(at, from, length * rate + 0.01);
  }

  // Plays the `samples` of a sound of the game.
  function playSamples(samples, options) {
    const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(Float32Array.from(samples), 0);
    play(buffer, options);
  }

  // A deep tone that sinks.
  function boom({ at, volume, from, to, length }) {
    const tone = context.createOscillator();
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.exponentialRampToValueAtTime(to, at + length);
    tone.connect(
      createVolume([
        [at, 0],
        [at + 0.006, volume],
        [at + length, 0]
      ])
    );
    tone.start(at);
    tone.stop(at + length);
  }

  // The roar of a fire that dies away.
  function roar(at, length) {
    const noise = context.createBuffer(2, Math.ceil(length * RATE), RATE);
    for (const channel of [0, 1]) {
      const values = noise.getChannelData(channel);
      for (let i = 0; i < values.length; i++) values[i] = random() * 2 - 1;
    }
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(5200, at);
    filter.frequency.exponentialRampToValueAtTime(130, at + length);
    source.connect(filter);
    filter.connect(
      createVolume([
        [at, 0],
        [at + 0.01, 0.8],
        [at + 0.35, 0.4],
        [at + length, 0]
      ])
    );
    source.start(at);
  }

  const crash = (options) =>
    playSamples(
      createAccidentSamples(SAMPLE_RATE, random, { isScooter: false }),
      options
    );

  function explode(at, length) {
    const bang = createBackfireSamples(SAMPLE_RATE, random);
    playSamples(bang, { at, length: 1.2, rate: 0.45, volume: 1 });
    crash({ at, length: 1.6, rate: 0.5, volume: 0.6 });
    boom({ at, volume: 1.1, from: 95, to: 26, length: 1.5 });
    roar(at, length);
  }

  function land(at) {
    crash({ at, length: 0.9, rate: 0.75, volume: 0.8 });
    boom({ at, volume: 0.9, from: 90, to: 34, length: 0.5 });
  }

  return { play, explode, land };
}

// The sound of the action reel, for writeMp4: what the first reel sounds like at each cut, and the explosions.
export async function makeActionSound(plan) {
  const reel = await mixReel(null);
  const context = new OfflineAudioContext(2, Math.round(plan.at(-1).end * RATE), RATE);
  const press = context.createDynamicsCompressor();
  press.threshold.value = -12;
  press.ratio.value = 3;
  press.connect(context.destination);
  const { play, explode, land } = createPlayer(context, press);
  for (const { film, from, speed, start, end, hits } of plan) {
    if (film === 'reel') {
      play(reel, { at: start, from, length: end - start, rate: speed, volume: 0.85 });
      continue;
    }
    const [{ at }, landing] = hits;
    play(reel, { at: start, from: FULL_THROTTLE, length: at - start, volume: 0.8 });
    const length = Math.min(1.4, end - at);
    play(reel, { at, from: SLOW_ENGINE, length, rate: 0.85, volume: 0.35 });
    explode(at, Math.min(3, end - at));
    if (landing) land(landing.at);
  }
  const mix = await context.startRendering();
  const channels = [0, 1].map((i) => mix.getChannelData(i));
  const highest = channels.reduce(
    (most, values) =>
      values.reduce((high, value) => Math.max(high, Math.abs(value)), most),
    0
  );
  for (const values of channels)
    for (let i = 0; i < values.length; i++) values[i] *= PEAK / highest;
  return encodeMix(mix);
}
