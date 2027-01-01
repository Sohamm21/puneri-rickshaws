import { FRAME_RATE, planReel } from '../../reel.js';
import { createDesk } from './desk.js';
import { FILES, playScore } from './score.js';

const RATE = 48_000;
const CHANNELS = 2;
const BITRATE = 192_000;
const CODEC = 'mp4a.40.2';
// What every AAC sample holds, in values.
const FRAME = 1024;
// The loudest value of the whole mix, which leaves room for what AAC adds.
const PEAK = 0.84;
// Brings loud and quiet closer together, as for the speaker of a phone.
const PRESS = { threshold: -14, ratio: 2.5, attack: 0.012, release: 0.14, knee: 8 };
const DRIVE = 1.3;

// Loads the recordings of score.js.
export async function loadSounds(context) {
  const load = async ([name, address]) => {
    const response = await fetch(address);
    if (!response.ok) throw new Error(`${address} is missing`);
    return [name, await context.decodeAudioData(await response.arrayBuffer())];
  };
  return Object.fromEntries(await Promise.all(Object.entries(FILES).map(load)));
}

// Makes the sound of the whole reel as an AudioBuffer, with a heartbeat for the titles in `language`.
export async function mixReel(language) {
  const plan = planReel();
  const { from, count } = plan.at(-1);
  const context = new OfflineAudioContext(
    CHANNELS,
    Math.round(((from + count) / FRAME_RATE) * RATE),
    RATE
  );
  const press = context.createDynamicsCompressor();
  for (const [name, value] of Object.entries(PRESS)) press[name].value = value;
  press.connect(context.destination);
  playScore(createDesk(context, press), await loadSounds(context), {
    plan,
    frameRate: FRAME_RATE,
    language
  });
  const mix = await context.startRendering();
  const channels = [0, 1].map((i) => mix.getChannelData(i));
  // Rounds off the few highest peaks instead of making everything quiet for them.
  let highest = 0;
  for (const samples of channels)
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.tanh(samples[i] * DRIVE);
      highest = Math.max(highest, Math.abs(samples[i]));
    }
  for (const samples of channels)
    for (let i = 0; i < samples.length; i++) samples[i] *= PEAK / highest;
  return mix;
}

// How loud each half second is, in decibels.
export function measure(mix) {
  const [left, right] = [mix.getChannelData(0), mix.getChannelData(1)];
  const step = mix.sampleRate / 2;
  return Array.from({ length: Math.ceil(left.length / step) }, (_, k) => {
    let sum = 0;
    for (let i = k * step; i < Math.min(left.length, (k + 1) * step); i++)
      sum += left[i] ** 2 + right[i] ** 2;
    return Math.round(10 * Math.log10(sum / step / 2 + 1e-9));
  });
}

// Turns a mix into AAC, as the `sound` of mp4.js. The encoder puts some silence before it, which `skipped` values of the
// mix make up for.
export async function encodeMix(mix, skipped = 0) {
  const samples = [];
  let description = null;
  let failure = null;
  const encoder = new AudioEncoder({
    output(chunk, { decoderConfig } = {}) {
      if (decoderConfig?.description)
        description ??= new Uint8Array(decoderConfig.description);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, isKey: true });
    },
    error: (error) => (failure = error)
  });
  encoder.configure({
    codec: CODEC,
    sampleRate: RATE,
    numberOfChannels: CHANNELS,
    bitrate: BITRATE
  });
  const channels = [0, 1].map((i) => mix.getChannelData(i));
  for (let at = skipped; at < mix.length; at += FRAME) {
    const data = new Float32Array(FRAME * CHANNELS);
    channels.forEach((values, i) => data.set(values.subarray(at, at + FRAME), i * FRAME));
    const part = new AudioData({
      format: 'f32-planar',
      sampleRate: RATE,
      numberOfFrames: FRAME,
      numberOfChannels: CHANNELS,
      timestamp: Math.round(((at - skipped) * 1e6) / RATE),
      data
    });
    encoder.encode(part);
    part.close();
  }
  await encoder.flush();
  if (failure) throw failure;
  return {
    channels: CHANNELS,
    rate: RATE,
    description,
    samples: samples.slice(0, Math.ceil(mix.length / FRAME))
  };
}
