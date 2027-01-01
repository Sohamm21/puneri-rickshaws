import { clamp, lerp } from '../../shared/math.js';
import { getAudioContext, getAudioOutput } from './audioContext.js';

// Below this much sliding the tyres only rub, without a squeal.
const SQUEAL_FROM = 0.25;
// Metres a second at which it is as loud and as high as it gets.
const FULL_SPEED = 11;
const VOLUME = { squeal: 0.32, rub: 0.2 };
// The notes of the rubber, in hertz, and how much each is heard. They are not in tune.
const NOTES = [
  { pitch: 870, share: 1 },
  { pitch: 1190, share: 0.6 },
  { pitch: 1730, share: 0.3 }
];
const NARROWNESS = 22;
const RUB_PITCH = 420;
const NOISE_LENGTH = 2;
// Seconds for the sound to follow a change. Tyres let go faster than they calm down.
const GLIDE = { up: 0.03, down: 0.09 };

// How it sounds when the rear tyres slide by `skid`, from 0 to 1, at `speed`: the loudness of the
// squeal and of the rubbing below it, and how high the squeal is, where 1 is usual.
export function describeSkid(skid, speed) {
  const pace = clamp(Math.abs(speed) / FULL_SPEED, 0, 1);
  const bite = clamp((skid - SQUEAL_FROM) / (1 - SQUEAL_FROM), 0, 1);
  return {
    squeal: VOLUME.squeal * bite * Math.sqrt(pace),
    rub: VOLUME.rub * clamp(skid, 0, 1) * pace,
    pitch: lerp(0.8, 1.08, pace) * lerp(0.95, 1.04, bite)
  };
}

function createNoise(context) {
  const length = Math.round(NOISE_LENGTH * context.sampleRate);
  const noise = context.createBuffer(1, length, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

// Lets `source` through around `pitch` only, and into `output` with the loudness `share`.
function addBand(context, source, output, { pitch, narrowness, share }) {
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = pitch;
  band.Q.value = narrowness;
  const volume = context.createGain();
  volume.gain.value = share;
  source.connect(band).connect(volume).connect(output);
  return band;
}

// Tyres that slide over tar, made of noise that rings at the notes of rubber.
export function createSkidVoice(context, output) {
  const source = context.createBufferSource();
  source.buffer = createNoise(context);
  source.loop = true;
  const [squeal, rub] = [context.createGain(), context.createGain()];
  for (const { gain } of [squeal, rub]) gain.value = 0;
  squeal.connect(output);
  rub.connect(output);
  // A narrow band lets little noise through, so it has to be made louder again.
  const bands = NOTES.map(({ pitch, share }) =>
    addBand(context, source, squeal, {
      pitch,
      narrowness: NARROWNESS,
      share: share * Math.sqrt(NARROWNESS)
    })
  );
  addBand(context, source, rub, { pitch: RUB_PITCH, narrowness: 0.8, share: 1 });
  source.start();

  // Glides to a loudness, faster when it gets louder.
  function glide({ gain }, value) {
    const time = value > gain.value ? GLIDE.up : GLIDE.down;
    gain.setTargetAtTime(value, context.currentTime, time);
  }

  return {
    show(sound) {
      glide(squeal, sound.squeal);
      glide(rub, sound.rub);
      bands.forEach(({ frequency }, i) =>
        frequency.setTargetAtTime(NOTES[i].pitch * sound.pitch, context.currentTime, 0.05)
      );
    }
  };
}

// The screech of the player's own tyres. Call `update` every frame while driving.
export function createSkidSound() {
  let voice = null;
  let isSilent = true;

  function update(skid, speed) {
    if (skid <= 0 && isSilent) return;
    voice ??= createSkidVoice(getAudioContext(), getAudioOutput());
    isSilent = skid <= 0;
    voice.show(describeSkid(skid, speed));
  }

  return { update, stop: () => update(0, 0) };
}
