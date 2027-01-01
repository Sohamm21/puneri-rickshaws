import { createEngineVoice } from '../../../../client/audio/engineSound.js';
import { createSkidVoice, describeSkid } from '../../../../client/audio/skidSound.js';
import { createRandom } from '../../../../shared/random.js';
import { lerp } from '../../../../shared/math.js';

// Seconds between two steps of an engine or a tyre whose sound changes.
const STEP = 1 / 40;
// How loud each way of the desk is. A song goes on top of it (Soham's decision, 31 December 2026), so whatever goes on
// and on stays far back, and only the hits and the voices are strong.
const LEVELS = { street: 0.25, engines: 0.26, effects: 1.1, voices: 0.95 };
const NOISE_SECONDS = 4;
const SEED = 1212;
// The echo of a large hall, which makes hits big: its length, how soon it dies away, and how much of the effects goes in.
const HALL = { seconds: 2.4, decay: 0.55, share: 0.3, voices: 0.06 };

// The value at `time` of a line through `points`, each [second, value].
function follow(points, time) {
  const next = points.findIndex(([second]) => second > time);
  if (next === 0) return points[0][1];
  if (next === -1) return points.at(-1)[1];
  const [[from, before], [to, after]] = [points[next - 1], points[next]];
  return lerp(before, after, (time - from) / (to - from));
}

// Lets a gain or any other value of a sound go along a line through `points`.
function automate(param, points) {
  param.setValueAtTime(points[0][1], 0);
  for (const [second, value] of points)
    param.linearRampToValueAtTime(value, Math.max(0, second));
}

// Says a recording faster without a higher voice: short pieces, laid closer together where they fit best.
function speedUp(samples, sampleRate, pace) {
  const [piece, reach] = [0.04, 0.012].map((seconds) => Math.round(seconds * sampleRate));
  const step = piece / 2;
  const result = new Float32Array(Math.ceil(samples.length / pace) + piece);
  for (let to = 0; to + piece < result.length; to += step) {
    const wanted = Math.round(to * pace);
    let best = { fit: -Infinity, from: wanted };
    for (let from = Math.max(0, wanted - reach); from < wanted + reach; from += 4) {
      if (from + piece > samples.length) break;
      let fit = 0;
      for (let i = 0; i < step; i += 4) fit += result[to + i] * samples[from + i];
      if (fit > best.fit) best = { fit, from };
    }
    for (let i = 0; i < piece; i++) {
      const share = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / piece);
      result[to + i] += (samples[best.from + i] ?? 0) * share;
    }
  }
  return result;
}

// The mixing desk for a film: everything is placed at a second of it. The voices have a way of their own, and all else
// goes back a little while somebody speaks. `output` is where it all ends.
export function createDesk(context, output) {
  const random = createRandom(SEED);
  const { sampleRate } = context;
  // All but the voices goes through `rest`, which can hold its breath.
  const rest = context.createGain();
  rest.connect(output);
  const createWay = (volume, end = rest) => {
    const [way, level] = [context.createGain(), context.createGain()];
    level.gain.value = volume;
    way.connect(level).connect(end);
    return way;
  };
  const ways = {
    street: createWay(LEVELS.street),
    engines: createWay(LEVELS.engines),
    effects: createWay(LEVELS.effects),
    voices: createWay(LEVELS.voices, output)
  };
  const noise = context.createBuffer(1, NOISE_SECONDS * sampleRate, sampleRate);
  noise.getChannelData(0).forEach((_, i, all) => (all[i] = random() * 2 - 1));

  // Both sides of the echo are noise of their own, which makes it wide. It gets duller as it dies away.
  const echo = context.createBuffer(2, HALL.seconds * sampleRate, sampleRate);
  for (const side of [0, 1]) {
    const samples = echo.getChannelData(side);
    let soft = 0;
    for (let i = 0; i < samples.length; i++) {
      const time = i / sampleRate;
      soft += (random() * 2 - 1 - soft) * (0.5 * Math.exp(-time * 1.4) + 0.05);
      samples[i] = soft * Math.exp(-time / HALL.decay) * Math.min(1, time / 0.012);
    }
  }
  const hall = context.createConvolver();
  hall.buffer = echo;
  hall.connect(output);
  for (const [way, share] of [
    ['effects', HALL.share],
    ['voices', HALL.voices]
  ]) {
    const send = context.createGain();
    send.gain.value = share;
    ways[way].connect(send).connect(hall);
  }

  // A volume that follows `points`, on one side of the street (-1 is the left), on its way out.
  function createPlace(way, points, side = 0) {
    const gain = context.createGain();
    automate(gain.gain, points);
    const pan = context.createStereoPanner();
    if (Array.isArray(side)) automate(pan.pan, side);
    else pan.pan.value = side;
    gain.connect(pan).connect(ways[way]);
    return gain;
  }

  // Samples between -1 and 1 as something to play.
  function createSound(samples, rate = sampleRate) {
    const sound = context.createBuffer(1, samples.length, rate);
    sound.copyToChannel(samples, 0);
    return sound;
  }

  // Plays a sound from `from` to `to` of its own seconds. Below 1, `rate` is slow motion, and `pace` speaks faster.
  function play(sound, options) {
    const { at, volume = 1, side = 0, rate = 1, pace = 1, way = 'effects' } = options;
    const { from = 0, to = sound.duration, dull = 20_000, fade = 0.02 } = options;
    let part = sound
      .getChannelData(0)
      .slice(from * sound.sampleRate, to * sound.sampleRate);
    if (pace !== 1) part = speedUp(part, sound.sampleRate, pace);
    const source = context.createBufferSource();
    source.buffer = createSound(part, sound.sampleRate);
    source.playbackRate.value = rate;
    const length = source.buffer.duration / rate;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = dull;
    const place = createPlace(
      way,
      [
        [at, volume],
        [at + length - fade, volume],
        [at + length, 0]
      ],
      side
    );
    source.connect(filter).connect(place);
    source.start(at);
  }

  // Air, dust, water or cloth: noise around a pitch that goes along `pitch`, as loud as `volume`. Both are points.
  function blow({ pitch, volume, side = 0, narrow = 0.8, way = 'effects' }) {
    const [from, to] = [volume[0][0], volume.at(-1)[0]];
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = narrow;
    automate(band.frequency, pitch);
    source.connect(band).connect(createPlace(way, volume, side));
    source.start(Math.max(0, from), random() * NOISE_SECONDS);
    source.stop(to);
  }

  // A deep blow that is felt more than heard. Its upper tone is for the small speakers of phones.
  function boom({ at, volume, from = 120, to = 42, decay = 0.22 }) {
    for (const [times, share] of [
      [1, 1],
      [2.6, 0.35]
    ]) {
      const tone = context.createOscillator();
      tone.frequency.setValueAtTime(from * times, at);
      tone.frequency.exponentialRampToValueAtTime(to * times, at + 0.12);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume * share, at + 0.004);
      gain.gain.setTargetAtTime(0, at + 0.01, decay / (times > 1 ? 2.5 : 1));
      tone.connect(gain).connect(ways.effects);
      tone.start(at);
      tone.stop(at + decay * 8);
    }
  }

  // Air and a deep tone that grow until `at` and stop dead, so that whatever comes then hits harder.
  function swell({ at, length, volume }) {
    const from = at - length;
    blow({
      pitch: [
        [from, 180],
        [at, 3200]
      ],
      narrow: 0.6,
      volume: [
        [from, 0],
        [at - length * 0.35, volume * 0.25],
        [at - 0.03, volume],
        [at, 0]
      ]
    });
    sweepTone({ from, to: at, pitch: [45, 150], volume: volume * 0.15, isGrowing: true });
  }

  // A deep tone that glides from one pitch to another.
  function sweepTone({ from, to, pitch, volume, isGrowing = false }) {
    const tone = context.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(pitch[0], from);
    tone.frequency.exponentialRampToValueAtTime(pitch[1], to);
    tone.connect(
      createPlace('effects', [
        [from, 0],
        [isGrowing ? to - 0.03 : from + 0.03, volume],
        [to, 0]
      ])
    );
    tone.start(from);
    tone.stop(to);
  }

  // Time slows down: everything sinks at once, and a dark rumble with a slow pulse stays until it goes on.
  function slowDown({ from, to }) {
    sweepTone({ from, to: from + 0.55, pitch: [260, 38], volume: 0.35 });
    const rumble = [
      [from, 0],
      [from + 0.2, 0.3],
      [to - 0.1, 0.25],
      [to + 0.05, 0]
    ];
    blow({ pitch: [[from, 75]], narrow: 1.2, volume: rumble });
    swell({ at: to, length: Math.min(0.5, (to - from) / 2), volume: 0.35 });
  }

  // Everything but the voices is quiet for a moment, so that what comes at `to` hits harder.
  function hush({ from, to, left }) {
    rest.gain.setTargetAtTime(left, from, (to - from) / 5);
    rest.gain.setTargetAtTime(1, to - 0.002, 0.0005);
  }

  // The context as the sounds of the game know it, with a clock that can be set: they plan from "now" on.
  function createClock(start) {
    let now = start;
    const clocked = new Proxy(context, {
      get(target, key) {
        if (key === 'currentTime') return now;
        const value = target[key];
        return typeof value === 'function' ? value.bind(target) : value;
      }
    });
    return { clocked, set: (time) => (now = time) };
  }

  // An engine of the game, whose turns a minute, pull (0 to 1), loudness and side go along points.
  function runEngine(recording, { revs, load = 0.7, volume, side = 0 }) {
    const [from, to] = [volume[0][0], volume.at(-1)[0]];
    const { clocked, set } = createClock(from);
    const place = createPlace('engines', volume, side);
    const voice = createEngineVoice(clocked, place, recording, random);
    for (let time = from; time < to; time += STEP) {
      set(time);
      voice.update({ revs: follow(revs, time), load }, Math.min(to, time + STEP * 2));
    }
  }

  // Tyres of the game that slide, as hard as `skid` says (0 to 1), at `speed` metres a second.
  function slide({ skid, speed, volume = 1, side = 0 }) {
    const [from, to] = [skid[0][0], skid.at(-1)[0]];
    const { clocked, set } = createClock(from);
    const place = createPlace(
      'effects',
      [
        [from, volume],
        [to, volume],
        [to + 0.3, 0]
      ],
      side
    );
    const voice = createSkidVoice(clocked, place);
    for (let time = from; time <= to; time += STEP) {
      set(time);
      voice.show(describeSkid(follow(skid, time), follow(speed, time)));
    }
  }

  return {
    ways,
    random,
    createSound,
    play,
    blow,
    boom,
    swell,
    slowDown,
    hush,
    runEngine,
    slide,
    automate
  };
}
