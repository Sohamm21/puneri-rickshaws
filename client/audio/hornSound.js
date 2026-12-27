import { cleanHorn } from '../../shared/horns.js';

// How each horn sounds: notes with a start and length in seconds, and a pitch in hertz that can
// slide to another. All of it is made up here, so there are no sound files to load.
export const VOICES = {
  // Rubber bulb squeezed twice. The pitch sags as the air runs out.
  bhopu: {
    wave: 'sawtooth',
    muffle: 1100,
    volume: 0.5,
    notes: [
      { at: 0, length: 0.2, pitches: [310], slideTo: 235 },
      { at: 0.27, length: 0.36, pitches: [330], slideTo: 215 }
    ]
  },
  // Ordinary electric horn: two clashing tones.
  beep: {
    wave: 'square',
    muffle: 2600,
    volume: 0.22,
    notes: [{ at: 0, length: 0.42, pitches: [415, 523] }]
  },
  // Impatient scooter.
  peepee: {
    wave: 'square',
    muffle: 3600,
    volume: 0.2,
    notes: [0, 0.14, 0.28].map((at) => ({ at, length: 0.09, pitches: [780, 820] }))
  },
  // Our own little tune, as on buses to the hills.
  musical: {
    wave: 'sawtooth',
    muffle: 2300,
    volume: 0.26,
    notes: [392, 494, 587, 494, 659, 587].map((pitch, i) => ({
      at: i * 0.13,
      length: i === 5 ? 0.34 : 0.12,
      pitches: [pitch, pitch * 1.5]
    }))
  },
  // Air horn far too big for three wheels.
  truck: {
    wave: 'sawtooth',
    muffle: 1500,
    volume: 0.34,
    notes: [{ at: 0, length: 0.85, pitches: [147, 185, 220] }]
  }
};
const ATTACK = 0.012;
const RELEASE = 0.05;

function getLength({ notes }) {
  return Math.max(...notes.map(({ at, length }) => at + length)) + RELEASE;
}

// Plays the horns. Browsers only allow sound after a click or a key press, so everything is
// created at the first one.
export function createHornSound() {
  let context = null;
  let busyUntil = 0;

  function playNote({ at, length, pitches, slideTo }, { wave, volume }, output, now) {
    const start = now + at;
    const end = start + length;
    const loudness = context.createGain();
    loudness.gain.setValueAtTime(0, start);
    loudness.gain.linearRampToValueAtTime(volume / pitches.length, start + ATTACK);
    loudness.gain.setValueAtTime(volume / pitches.length, end - RELEASE / 2);
    loudness.gain.linearRampToValueAtTime(0, end + RELEASE / 2);
    loudness.connect(output);
    for (const pitch of pitches) {
      const tone = context.createOscillator();
      tone.type = wave;
      tone.frequency.setValueAtTime(pitch, start);
      if (slideTo) tone.frequency.exponentialRampToValueAtTime(slideTo, end);
      tone.connect(loudness);
      tone.start(start);
      tone.stop(end + RELEASE);
    }
  }

  // `isInterrupting` cuts in on a horn that is still sounding.
  function play(hornId, { isInterrupting = false } = {}) {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume();
    const now = context.currentTime;
    if (!isInterrupting && now < busyUntil) return;
    const voice = VOICES[cleanHorn(hornId)];
    const muffler = context.createBiquadFilter();
    muffler.type = 'lowpass';
    muffler.frequency.value = voice.muffle;
    muffler.connect(context.destination);
    voice.notes.forEach((note) => playNote(note, voice, muffler, now));
    busyUntil = now + getLength(voice);
  }

  return { play };
}
