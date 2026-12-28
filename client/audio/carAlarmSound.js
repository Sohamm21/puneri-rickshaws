import { clamp, lerp } from '../../shared/math.js';
import { getAudioContext, getAudioOutput } from './audioContext.js';

const SAMPLE_RATE = 22050;
// Quiet enough to talk over, even right beside the car.
const VOLUME = 0.16;
// Metres at which only half of that is left.
const HALF_VOLUME_DISTANCE = 9;
// Seconds in which it gets louder or quieter. A sudden step would click.
const VOLUME_CHANGE = 0.05;
// The two tunes that cheap alarms go through: a siren that swings up and down, then quick pips.
// Pitches are in hertz and times in seconds.
const TUNES = [
  { length: 2, cycle: 0.5, from: 720, to: 1250, isSwinging: true },
  { length: 1.5, cycle: 0.25, from: 1050, to: 1050, soundShare: 0.55 }
];
const EDGE = 0.008;
// A small horn rasps, so the third and fifth tones above the pitch are strong.
const OVERTONES = [
  [1, 1],
  [3, 0.3],
  [5, 0.12]
];

// One round of the alarm as samples, which can be repeated.
export function createAlarmSamples(sampleRate) {
  const length = TUNES.reduce((sum, tune) => sum + tune.length, 0);
  const samples = new Float32Array(Math.round(length * sampleRate));
  let first = 0;
  let phase = 0;
  for (const { length: tuneLength, cycle, from, to, isSwinging, soundShare } of TUNES) {
    const count = Math.round(tuneLength * sampleRate);
    for (let i = 0; i < count && first + i < samples.length; i++) {
      const time = (i / sampleRate) % cycle;
      const swing = isSwinging ? 1 - Math.abs((2 * time) / cycle - 1) : 0;
      phase += (2 * Math.PI * lerp(from, to, swing)) / sampleRate;
      const sounding = isSwinging ? tuneLength : cycle * soundShare;
      const elapsed = isSwinging ? i / sampleRate : time;
      const loudness = clamp(Math.min(elapsed, sounding - elapsed) / EDGE, 0, 1);
      for (const [overtone, share] of OVERTONES) {
        samples[first + i] += Math.sin(phase * overtone) * share * loudness;
      }
    }
    first += count;
  }
  return samples;
}

// The alarm of a parked car. There is only ever one, however many cars were hit.
export function createCarAlarmSound() {
  let buffer = null;
  // What is sounding now, as { source, loudness }.
  let current = null;

  // Makes the sound ahead of time, so the first alarm does not hold up the game.
  function prepare() {
    if (buffer) return;
    const samples = createAlarmSamples(SAMPLE_RATE);
    buffer = getAudioContext().createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
  }

  function start() {
    prepare();
    const context = getAudioContext();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const loudness = context.createGain();
    loudness.gain.value = 0;
    source.connect(loudness).connect(getAudioOutput());
    source.start();
    current = { source, loudness };
  }

  function stop() {
    if (!current) return;
    const { source, loudness } = current;
    const now = getAudioContext().currentTime;
    loudness.gain.setTargetAtTime(0, now, VOLUME_CHANGE);
    source.stop(now + VOLUME_CHANGE * 5);
    current = null;
  }

  // Call once per frame with how many metres away the car is, or null while no alarm is on.
  function update(distance) {
    if (distance === null) {
      stop();
      return;
    }
    if (!current) start();
    const volume = VOLUME / (1 + distance / HALF_VOLUME_DISTANCE);
    const now = getAudioContext().currentTime;
    current.loudness.gain.setTargetAtTime(volume, now, VOLUME_CHANGE);
  }

  return { update, prepare };
}
