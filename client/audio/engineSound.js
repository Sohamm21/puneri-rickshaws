import { ENGINE } from '../../shared/config.js';
import { clamp, lerp } from '../../shared/math.js';
import { getAudioContext, getAudioOutput } from './audioContext.js';
import { START_SOUND } from './startSound.js';

// Middle of single engine beats in the ignition recording, in seconds. The engine fires on every
// second turn, so a strong beat and a weak one take turns: that is the "tuk-tuk". Playing these
// closer together or further apart changes the speed of the engine but keeps its real voice.
const STRONG_BEATS = [4.474, 4.544, 4.613, 4.679, 4.744, 4.807, 4.869, 4.93];
const WEAK_BEATS = [4.508, 4.579, 4.646, 4.713, 4.776, 4.84, 4.902, 4.964];
// Seconds of recording used on each side of a beat, up to the beat next to it.
const LONGEST_SIDE = 0.034;
const SHORTEST_SIDE = 0.015;
// Share of each beat that is the average of all of its kind. Street noise and hiss differ from beat
// to beat and cancel out in the average. The rest keeps the beats from sounding identical.
const SMOOTHING = 0.8;
// Beats come a little early or late, as a share of the time between them.
const UNEVENNESS = 0.05;
// The recording is quiet, so these are well above 1. A pulling engine is louder and brighter.
const VOLUME = { idle: 2.4, full: 4.6 };
const BRIGHTNESS = { idle: 950, full: 1500 };
// The pipe sounds slightly higher when the engine turns fast.
const PITCH = { idle: 0.94, full: 1.2 };
// How far ahead beats are planned, in seconds, so a slow frame leaves no gap.
const LOOK_AHEAD = 0.1;
const FADE_IN = 0.5;
const FADE_OUT = 0.08;
// Seconds for loudness and brightness to follow a change, which hides the steps between frames.
const GLIDE = 0.04;

// Cuts the beats around `middles` out of the recording, with less of the noise behind them. Each has
// its middle at LONGEST_SIDE.
function cutBeats(context, recording, middles) {
  const { sampleRate } = recording;
  const samples = recording.getChannelData(0);
  const length = Math.round(LONGEST_SIDE * 2 * sampleRate);
  const starts = middles.map((middle) =>
    Math.round((middle - LONGEST_SIDE) * sampleRate)
  );
  const average = Float32Array.from({ length }, (_, i) => {
    const total = starts.reduce((sum, start) => sum + samples[start + i], 0);
    return total / starts.length;
  });
  return starts.map((start) => {
    const beat = context.createBuffer(1, length, sampleRate);
    const cleaned = average.map((value, i) => lerp(samples[start + i], value, SMOOTHING));
    beat.copyToChannel(cleaned, 0);
    return beat;
  });
}

// The sound of one running engine, cut from `recording` and played into `output`.
export function createEngineVoice(context, output, recording, random = Math.random) {
  const strongBeats = cutBeats(context, recording, STRONG_BEATS);
  const weakBeats = cutBeats(context, recording, WEAK_BEATS);
  // Two in a row cut the hiss off more steeply than one.
  const filters = [0, 1].map(() => {
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0;
    filter.frequency.value = BRIGHTNESS.idle;
    return filter;
  });
  const volume = context.createGain();
  volume.gain.value = VOLUME.idle;
  filters[0].connect(filters[1]).connect(volume).connect(output);
  let nextBeat = context.currentTime;
  let isStrong = true;

  // Plays one beat of the recording, fading in before its middle and out after it.
  function playBeat(time, side, pitch) {
    const beats = isStrong ? strongBeats : weakBeats;
    const beat = context.createBufferSource();
    beat.buffer = beats[Math.floor(random() * beats.length)];
    beat.playbackRate.value = pitch * (0.98 + random() * 0.04);
    const shape = context.createGain();
    shape.gain.setValueAtTime(0, time);
    shape.gain.linearRampToValueAtTime(0.9 + random() * 0.2, time + side);
    shape.gain.linearRampToValueAtTime(0, time + side * 2);
    beat.connect(shape).connect(filters[0]);
    beat.start(time, Math.max(0, LONGEST_SIDE - side * pitch), side * 2 * pitch);
  }

  // Plans the beats up to `until`. `revs` is turns a minute and `load` is how hard the engine
  // pulls, from 0 to 1.
  function update({ revs, load }, until) {
    const now = context.currentTime;
    const speedShare = clamp(
      (revs - ENGINE.idleRevs) / (ENGINE.topRevs - ENGINE.idleRevs),
      0,
      1
    );
    const effort = load * 0.65 + speedShare * 0.35;
    volume.gain.setTargetAtTime(lerp(VOLUME.idle, VOLUME.full, effort), now, GLIDE);
    const brightness = lerp(BRIGHTNESS.idle, BRIGHTNESS.full, effort);
    for (const { frequency } of filters)
      frequency.setTargetAtTime(brightness, now, GLIDE);

    const spacing = 60 / revs;
    const side = clamp(spacing * 1.2, SHORTEST_SIDE, LONGEST_SIDE);
    // After a long pause, carry on from now instead of catching up on missed beats.
    nextBeat = Math.max(nextBeat, now);
    while (nextBeat < until) {
      playBeat(nextBeat, side, lerp(PITCH.idle, PITCH.full, speedShare));
      nextBeat += spacing * (1 + (random() - 0.5) * UNEVENNESS * 2);
      isStrong = !isStrong;
    }
  }

  return { update };
}

// The player's own engine while driving. It starts at the first `update` and runs until `stop`.
export function createEngineSound() {
  let recording = null;
  let isLoading = false;
  let voice = null;
  let fade = null;

  // Usually instant, because the start sound has just played the same file.
  async function load(context) {
    isLoading = true;
    try {
      const response = await fetch(START_SOUND);
      recording = await context.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      // Driving works without it. `isLoading` stays on, so it does not try again every frame.
      console.warn('No engine sound:', error.message);
    }
  }

  function start(context) {
    fade = context.createGain();
    fade.gain.setValueAtTime(0, context.currentTime);
    fade.gain.linearRampToValueAtTime(1, context.currentTime + FADE_IN);
    fade.connect(getAudioOutput());
    voice = createEngineVoice(context, fade, recording);
  }

  function update(engine) {
    const context = getAudioContext();
    if (!recording) {
      if (!isLoading) load(context);
      return;
    }
    if (!voice) start(context);
    voice.update(engine, context.currentTime + LOOK_AHEAD);
  }

  function stop() {
    if (!voice) return;
    const { gain } = fade;
    const now = getAudioContext().currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, FADE_OUT / 3);
    voice = null;
  }

  return { update, stop };
}
