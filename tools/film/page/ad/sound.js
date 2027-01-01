import { RECORDINGS } from '../../../../client/audio/hornRecordings.js';
import { AD_BEAT } from '../../adPlan.js';
import { FRAME_RATE, planReel } from '../../reel.js';
import { createPlayer } from '../action/sound.js';
import { createDesk } from '../sound/desk.js';
import { encodeMix, loadSounds, mixReel } from '../sound/mixing.js';

const RATE = 48_000;
const PEAK = 0.84;
const PRESS = { threshold: -14, ratio: 3, attack: 0.006, release: 0.14, knee: 8 };
// How loud the sound of the first reel is under its shots here.
const REEL_VOLUME = 0.75;
// The dhol, in quarters of a beat over four beats: its deep and its bright side.
const DHOL = { length: 16, deep: [0, 6, 8], bright: [3, 4, 10, 12, 14, 15] };
// The films between which the dhol plays. It keeps quiet before the last seconds.
const DRUMMED = { from: 'beamDrift', to: 'dropLong' };

// A drum like a dhol, struck on its deep or on its bright side.
function strike(desk, at, isDeep, volume) {
  if (isDeep) {
    desk.boom({ at, volume, from: 135, to: 62, decay: 0.16 });
    return;
  }
  desk.boom({ at, volume: volume * 0.35, from: 430, to: 330, decay: 0.03 });
  const slap = [
    [at, volume * 0.8],
    [at + 0.05, 0]
  ];
  desk.blow({ pitch: [[at, 2100]], narrow: 1.6, volume: slap, side: 0.15 });
}

// The dhol from one second to another.
function drum(desk, { from, to }) {
  const step = AD_BEAT / 4;
  const count = Math.round((to - from) / step);
  for (let i = 0; i < count; i++) {
    const place = i % DHOL.length;
    if (DHOL.deep.includes(place)) strike(desk, from + i * step, true, 0.5);
    if (DHOL.bright.includes(place)) strike(desk, from + i * step, false, 0.34);
  }
}

// A lamp that is switched to its high beam at `at`: a click, a blow, and a bright tone that hangs in the ears for `length`
// seconds.
function flashBeam(desk, at, length, volume = 1) {
  desk.boom({ at, volume: 0.8 * volume, from: 150, to: 46, decay: 0.3 });
  desk.blow({
    pitch: [
      [at, 5200],
      [at + 0.3, 2600]
    ],
    narrow: 0.7,
    volume: [
      [at, 0.7 * volume],
      [at + 0.04, 0.35 * volume],
      [at + length, 0]
    ]
  });
  desk.blow({
    pitch: [[at, 3100]],
    narrow: 60,
    volume: [
      [at, 0],
      [at + 0.12, 1.6 * volume],
      [at + length * 0.6, 1.1 * volume],
      [at + length, 0]
    ]
  });
}

// What is heard in the shots of the high beam, which are not in the first reel. Each starts at the second `at`.
const SCENES = {
  beamHit(desk, sounds, at) {
    const { from, to } = RECORDINGS.trumpet;
    desk.swell({ at: at + 0.42, length: 0.42, volume: 0.4 });
    desk.runEngine(sounds.engine, {
      revs: [
        [at, 3300],
        [at + 1.7, 4900]
      ],
      load: 1,
      volume: [
        [at, 0.6],
        [at + 1.4, 1.2],
        [at + 1.75, 0.2]
      ]
    });
    flashBeam(desk, at + 0.42, 1.7);
    desk.play(sounds.horn, { at: at + 0.75, from, to, volume: 0.4, fade: 0.2 });
    desk.swell({ at: at + 1.71, length: 0.7, volume: 0.6 });
  },
  beamEyes(desk, sounds, at) {
    desk.runEngine(sounds.engine, {
      revs: [
        [at, 3100],
        [at + 0.5, 3000],
        [at + 1, 2300],
        [at + 1.5, 2600],
        [at + 2.15, 4200]
      ],
      volume: [
        [at, 0.6],
        [at + 0.4, 0.5],
        [at + 0.6, 0.16],
        [at + 1.3, 0.16],
        [at + 1.6, 0.7],
        [at + 2.15, 0.7]
      ]
    });
    flashBeam(desk, at + 0.28, 1.4, 0.9);
    // The other auto goes past on his right.
    desk.blow({
      pitch: [
        [at + 0.7, 1500],
        [at + 1.15, 420]
      ],
      side: [
        [at + 0.7, 0.2],
        [at + 1.1, 1]
      ],
      volume: [
        [at + 0.7, 0],
        [at + 0.95, 0.8],
        [at + 1.25, 0]
      ]
    });
    desk.slide({
      skid: [
        [at + 1.35, 0.2],
        [at + 1.5, 0.9],
        [at + 1.95, 0.3]
      ],
      speed: [[at, 11]],
      volume: 0.5
    });
  },
  beamDrift(desk, sounds, at) {
    const side = [
      [at, -0.3],
      [at + 1, 0],
      [at + 1.5, 0.9]
    ];
    desk.runEngine(sounds.engine, {
      revs: [
        [at, 4400],
        [at + 0.4, 3000],
        [at + 1, 2600],
        [at + 1.2, 4600],
        [at + 1.75, 4300]
      ],
      load: 1,
      volume: [
        [at, 0.7],
        [at + 1.1, 0.8],
        [at + 1.3, 1.2],
        [at + 1.75, 0.3]
      ],
      side
    });
    desk.slide({
      skid: [
        [at, 0.5],
        [at + 0.3, 1],
        [at + 1.3, 1],
        [at + 1.6, 0.2]
      ],
      speed: [[at, 13]],
      volume: 0.85,
      side
    });
  },
  beamChase(desk, sounds, at) {
    for (const [pitch, side] of [
      [1, 0.2],
      [0.82, -0.3]
    ])
      desk.runEngine(sounds.engine, {
        revs: [
          [at, 3900 * pitch],
          [at + 1.7, 4700 * pitch]
        ],
        load: 0.9,
        side,
        volume: [
          [at, 0.5],
          [at + 1.5, 0.9],
          [at + 1.72, 0.1]
        ]
      });
    flashBeam(desk, at + 0.45, 1.25);
    desk.slide({
      skid: [
        [at + 0.9, 0.3],
        [at + 1.05, 0.9],
        [at + 1.55, 0.6]
      ],
      speed: [[at, 13]],
      volume: 0.7
    });
    desk.swell({ at: at + 1.705, length: 0.9, volume: 0.9 });
  }
};

// The name on the last card: the auto idles, and the dhol says its last word under the call to play.
function close(desk, sounds, at, end) {
  desk.runEngine(sounds.engine, {
    revs: [[at, 1350]],
    load: 0.3,
    volume: [
      [at, 0.3],
      [at + 0.5, 0.6],
      [end - 0.4, 0.5],
      [end - 0.02, 0]
    ]
  });
  [3, 4.5, 5].forEach((beat) => strike(desk, at + beat * AD_BEAT, true, 0.6));
  [3.75, 4, 4.75, 5].forEach((beat) => strike(desk, at + beat * AD_BEAT, false, 0.4));
}

// Brings the whole mix to one loudness, with its highest peaks rounded off.
function level(mix) {
  const channels = [0, 1].map((i) => mix.getChannelData(i));
  let highest = 0;
  for (const samples of channels)
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.tanh(samples[i] * 1.3);
      highest = Math.max(highest, Math.abs(samples[i]));
    }
  for (const samples of channels)
    for (let i = 0; i < samples.length; i++) samples[i] *= PEAK / highest;
}

// The sound of the advertisement, for writeMp4: the first reel under its own shots, new sounds under the new ones, and a
// dhol on the beat.
export async function makeAdSound(plan) {
  const reel = await mixReel(null);
  const reelStarts = Object.fromEntries(
    planReel().map(({ name, from }) => [name, from / FRAME_RATE])
  );
  const length = plan.at(-1).end;
  const context = new OfflineAudioContext(2, Math.round(length * RATE), RATE);
  const press = context.createDynamicsCompressor();
  for (const [name, value] of Object.entries(PRESS)) press[name].value = value;
  press.connect(context.destination);
  const sounds = await loadSounds(context);
  const desk = createDesk(context, press);
  const player = createPlayer(context, press);
  for (const { film, from, start, end, hits, phrases } of plan) {
    if (film in reelStarts)
      player.play(reel, {
        at: start,
        from: reelStarts[film] + from,
        length: end - start,
        volume: REEL_VOLUME
      });
    SCENES[film]?.(desk, sounds, start - from);
    if (film === 'leap') {
      const [fire, landing] = hits;
      player.explode(Math.max(start, fire.at), 2.2);
      player.land(landing.at);
    }
    // Every strong word lands with a blow.
    for (const { at, isStrong } of phrases.flatMap(({ lines }) => lines))
      desk.boom({
        at: start + at,
        volume: isStrong ? 0.55 : 0.3,
        from: 110,
        to: 40,
        decay: 0.2
      });
  }
  const findStart = (name) => plan.find(({ film }) => film === name).start;
  drum(desk, { from: findStart(DRUMMED.from), to: findStart(DRUMMED.to) });
  close(desk, sounds, plan.at(-1).start, length);
  const mix = await context.startRendering();
  level(mix);
  return encodeMix(mix);
}
