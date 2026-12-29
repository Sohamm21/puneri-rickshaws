import { lerp } from '../../shared/math.js';
import { createRandom } from '../../shared/random.js';
import { getAudioContext, getAudioOutput } from './audioContext.js';

const VARIANTS = 4;
// Half the usual rate is enough for these pitches, and takes half the time to make.
const SAMPLE_RATE = 22050;
// Many knocks can come at once. Closer together than this they would only be noise.
const LEAST_GAP = 0.045;

// Plays knocks that `createSamples(sampleRate, random)` makes. `volume` is { least, most } for the
// lightest and the hardest one.
export function createKnockPlayer({ createSamples, seed, volume }) {
  let knocks = null;
  let lastTime = -Infinity;

  // Makes the sounds ahead of time, so the first knock does not hold up the game.
  function prepare() {
    if (knocks) return;
    const context = getAudioContext();
    const random = createRandom(seed);
    knocks = Array.from({ length: VARIANTS }, () => {
      const samples = createSamples(SAMPLE_RATE, random);
      const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      return buffer;
    });
  }

  // `strength` is from 0 for a light knock to 1 for a hard one, and `share` how loud it is from far away.
  function play(strength, share = 1) {
    prepare();
    const context = getAudioContext();
    const now = context.currentTime;
    if (now - lastTime < LEAST_GAP) return;
    lastTime = now;
    const source = context.createBufferSource();
    source.buffer = knocks[Math.floor(Math.random() * knocks.length)];
    // Hard knocks sound lower, and no two are the same.
    source.playbackRate.value = lerp(1.02, 0.8, strength) * (0.92 + Math.random() * 0.16);
    const loudness = context.createGain();
    loudness.gain.value = lerp(volume.least, volume.most, strength) * share;
    source.connect(loudness).connect(getAudioOutput());
    source.start(now);
  }

  return { play, prepare };
}
