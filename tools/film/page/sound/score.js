import { createAccidentSamples } from '../../../../client/audio/accidentSound.js';
import { createBackfireSamples } from '../../../../client/audio/backfireSound.js';
import { RECORDINGS } from '../../../../client/audio/hornRecordings.js';
import { createPotholeSamples } from '../../../../client/audio/potholeSound.js';
import { getCues } from '../../cues.js';
import { CAPTIONS } from '../../captions/index.js';

// The recordings of the score, by name.
export const FILES = {
  engine: '/sounds/rickshaw-start.mp3',
  driver: '/tools/film/page/sound/driver.mp3',
  woman: '/sounds/voices/passenger-woman.mp3',
  man: '/sounds/voices/passenger-man.mp3',
  horn: '/sounds/horns/trumpet.mp3',
  farHorn: '/sounds/horns/funny.mp3'
};

// What is said: the seconds in the recording, and where and how in the film.
const LINES = [
  // Haggle: his price, her answer, and what he calls after her.
  { file: 'driver', from: 0.12, to: 0.95, at: 8.32, volume: 1.5, pace: 1.1, side: 0.3 },
  { file: 'woman', from: 25.56, to: 28.35, at: 9.1, volume: 1.9, pace: 1.38, side: -0.3 },
  { file: 'driver', from: 5.15, to: 6.58, at: 11.12, volume: 1.4, pace: 1.2, side: 0.3 },
  // Pothole: "my back is gone".
  { file: 'man', from: 12.28, to: 13.95, at: 21.9, volume: 2, pace: 1.1 },
  // Visor and smoke.
  { file: 'man', from: 22.28, to: 22.95, at: 25.12, volume: 1.3 },
  { file: 'man', from: 19.82, to: 21.6, at: 29.65, volume: 2, dull: 3500 },
  // The rider who falls.
  { file: 'man', from: 0, to: 1.25, at: 36.42, volume: 1.1, side: -0.3, fade: 0.3 }
];
// The cuts with a rush of air: [second, how strong, the side it goes to].
const RUSHES = [
  [4.6, 0.5, 1],
  [7.4, 0.8, 1],
  [12, 0.35, -1],
  [16.17, 0.4, 0],
  [21.23, 0.5, 1],
  [23.07, 0.8, -1],
  [29.07, 0.5, 0],
  [31.4, 0.8, 0],
  [35.53, 0.6, 0],
  [39.7, 0.8, 1],
  [42.93, 0.4, 0],
  [45.23, 0.45, 0]
];
const HEARTBEAT = { volume: 0.2, from: 80, to: 46, decay: 0.09 };
const HEARTBEAT_GAP = 0.19;
// Everything holds its breath before the bang: the seconds, and what is left of the sound.
const BREATH = { from: 27.75, to: 28.15, left: 0.02 };
// Hits with a very short one before them.
const HUSHED = [17.947, 20.63, 21.833, 29.187, 34.1, 36.393, 37.493, 42.15, 45.6];
// The moments that get a swell before them: [second, how long it grows, how strong].
const SWELLS = [
  [5.98, 0.5, 0.3],
  [17.947, 0.8, 0.6],
  [21.833, 0.3, 0.35],
  [36.393, 0.7, 0.8],
  [42.15, 0.7, 0.55],
  [45.6, 1.1, 0.7]
];
// The plate comes down at the end.
const PLATE = 45.6;

// The street under everything: a bed of far traffic, more of it by day than in the evening.
function addStreet(desk, sounds) {
  const levels = [
    [0, 0],
    [0.4, 0.5],
    [7, 0.32],
    [27, 0.3],
    [31, 0.2],
    [45, 0.2],
    [47.6, 0.24],
    [48.9, 0]
  ];
  for (const [pitch, share] of [
    [150, 1.1],
    [600, 0.22]
  ])
    desk.blow({
      way: 'street',
      pitch: [[0, pitch]],
      narrow: 0.5,
      volume: levels.map(([second, level]) => [second, level * share])
    });
  for (const [from, to, revs, side] of [
    [0, 4.6, 3100, -0.6],
    [0.6, 4.6, 2500, 0.7],
    [23, 27.2, 2700, 0.6]
  ])
    desk.runEngine(sounds.engine, {
      revs: [
        [from, revs],
        [to, revs * 1.12]
      ],
      load: 0.3,
      side,
      volume: [
        [from, 0],
        [from + 0.5, 0.1],
        [to - 0.2, 0.1],
        [to, 0]
      ]
    });
  const { from, to } = RECORDINGS.funny;
  for (const [at, side] of [
    [0.9, -0.7],
    [24, 0.7],
    [43.3, -0.8]
  ])
    desk.play(sounds.farHorn, { at, from, to, side, volume: 0.09, dull: 1800 });
}

// The autos and the bike, whose engines sink in slow motion.
function addEngines(desk, sounds) {
  const run = (revs, volume, more) =>
    desk.runEngine(sounds.engine, { revs, volume, ...more });
  // Towards the auto ahead, and the drift with its slow middle.
  run(
    [
      [2.1, 3000],
      [4.6, 4200]
    ],
    [
      [2.1, 0],
      [2.6, 0.35],
      [4.6, 0.6]
    ]
  );
  run(
    [
      [4.6, 4600],
      [5.15, 4300],
      [5.3, 1900],
      [6.2, 2000],
      [6.4, 4700],
      [7.4, 4300]
    ],
    [
      [4.6, 0.7],
      [5.2, 0.7],
      [5.35, 0.45],
      [6.2, 0.45],
      [6.6, 0.95],
      [7.4, 0.3]
    ],
    {
      side: [
        [4.6, -0.6],
        [5.5, 0],
        [6.4, 0],
        [6.9, 0.8]
      ],
      load: 0.9
    }
  );
  // Haggle: brakes, waits and shoots off.
  run(
    [
      [7.4, 3600],
      [8.1, 1500],
      [10.9, 1450],
      [11.1, 3000],
      [12, 4700]
    ],
    [
      [7.4, 0.6],
      [8.1, 0.22],
      [10.9, 0.22],
      [11.1, 0.6],
      [11.6, 0.7],
      [12.2, 0]
    ],
    {
      side: [
        [7.4, -0.5],
        [8, 0.2],
        [11, 0.2],
        [11.8, 0.9]
      ]
    }
  );
  // Steal: the red one cuts in, stands, and is gone.
  run(
    [
      [12, 4400],
      [12.9, 3900],
      [13.1, 1700],
      [13.7, 1500],
      [15.1, 1450],
      [15.3, 3200],
      [16.2, 4800]
    ],
    [
      [12, 0.6],
      [12.9, 0.7],
      [13.1, 0.4],
      [13.8, 0.24],
      [15.1, 0.24],
      [15.4, 0.75],
      [16.2, 0.5]
    ],
    {
      side: [
        [12, 0.6],
        [13, -0.2],
        [15.2, 0],
        [16, 0.7]
      ],
      load: 0.85
    }
  );
  // Race: two of them, one a little higher.
  for (const [side, by] of [
    [-0.55, 1],
    [0.55, 1.07]
  ])
    run(
      [
        [16.17, 3900 * by],
        [17.8, 4600 * by],
        [18, 1700 * by],
        [19.2, 1800 * by],
        [19.4, 3800]
      ],
      [
        [16.17, 0.5],
        [17.8, 0.65],
        [18, 0.3],
        [19.2, 0.3],
        [19.4, 0.4]
      ],
      { side, load: 0.9 }
    );
  // Breaker: the engine races in the air. Pothole.
  run(
    [
      [19.4, 3800],
      [19.7, 3900],
      [19.9, 2600],
      [20.5, 3000],
      [20.7, 3400],
      [21.23, 4000]
    ],
    [
      [19.4, 0.6],
      [19.7, 0.6],
      [19.9, 0.35],
      [20.5, 0.35],
      [20.7, 0.65],
      [21.23, 0.5]
    ]
  );
  run(
    [
      [21.23, 3700],
      [21.5, 3500],
      [21.7, 1500],
      [22.8, 1500],
      [23.07, 3200]
    ],
    [
      [21.23, 0.6],
      [21.5, 0.55],
      [21.7, 0.3],
      [22.8, 0.3],
      [23.07, 0.5]
    ]
  );
  // Beside the rider, in his helmet, and up to the bang.
  run(
    [
      [23.07, 3600],
      [24.2, 3900],
      [24.4, 2300],
      [24.93, 2300]
    ],
    [
      [23.07, 0.45],
      [24.2, 0.5],
      [24.4, 0.3],
      [24.93, 0.3]
    ],
    { side: -0.5 }
  );
  run(
    [
      [24.93, 2500],
      [26.4, 2300],
      [27.23, 3300]
    ],
    [
      [24.93, 0.3],
      [27.23, 0.38]
    ]
  );
  run(
    [
      [27.23, 2600],
      [27.8, 3300],
      [28.2, 2200],
      [29.07, 2300]
    ],
    [
      [27.23, 0.55],
      [27.8, 0.7],
      [28.2, 0.35],
      [29.07, 0.4]
    ],
    {
      side: [
        [27.23, -0.2],
        [29, 0.5]
      ],
      load: 1
    }
  );
  // In the auto full of smoke, and from the roofs down behind it.
  run(
    [
      [29.07, 3300],
      [30.4, 2300],
      [31.4, 3500]
    ],
    [
      [29.07, 0.5],
      [30.4, 0.4],
      [31.4, 0.6]
    ]
  );
  run(
    [
      [32.6, 3300],
      [34.1, 3700],
      [35.53, 4600]
    ],
    [
      [32.6, 0],
      [34, 0.35],
      [34.15, 0.75],
      [35.53, 0.8]
    ],
    { load: 0.9 }
  );
  // Knockdown: he comes from behind, hits, and drives on.
  run(
    [
      [35.53, 3900],
      [36.25, 4700],
      [36.4, 1700],
      [38, 1600],
      [38.2, 3300],
      [39.7, 3800]
    ],
    [
      [35.53, 0.5],
      [36.25, 0.8],
      [36.4, 0.35],
      [38, 0.25],
      [38.4, 0.4],
      [39.7, 0.08]
    ],
    {
      side: [
        [35.53, -0.4],
        [36.4, 0],
        [39, 0.8]
      ],
      load: 0.95
    }
  );
  // The gap: the bike at full throttle, slow between the two, and off.
  run(
    [
      [39.7, 3600],
      [40.5, 4900],
      [40.65, 1800],
      [42.2, 2200],
      [42.4, 4700],
      [42.93, 4900]
    ],
    [
      [39.7, 0.7],
      [40.5, 0.95],
      [40.65, 0.45],
      [42.2, 0.5],
      [42.4, 0.9],
      [42.93, 0.7]
    ],
    { load: 1 }
  );
  // The auto that stops, and waits until the end.
  run(
    [
      [42.93, 3800],
      [43.9, 2000],
      [44.5, 1450],
      [48.9, 1450]
    ],
    [
      [42.93, 0.5],
      [43.9, 0.4],
      [44.6, 0.22],
      [47.8, 0.2],
      [48.85, 0]
    ],
    {
      side: [
        [42.93, -0.7],
        [44.4, -0.2]
      ]
    }
  );
}

// Tyres that let go: the drift, the brakes in the haggle, the one who cuts in, wheels that spin, and the last stop.
function addTyres(desk) {
  desk.slide({
    skid: [
      [4.75, 0],
      [4.95, 1],
      [5.2, 1],
      [6.3, 0.9],
      [6.7, 0.5],
      [6.95, 0]
    ],
    speed: [
      [4.75, 11],
      [5.2, 11],
      [5.35, 5],
      [6.2, 5.5],
      [6.4, 10],
      [6.95, 8]
    ],
    side: [
      [4.75, -0.4],
      [6.3, 0.1],
      [6.9, 0.7]
    ],
    volume: 0.9
  });
  desk.slide({
    skid: [
      [7.42, 0.8],
      [7.8, 0.9],
      [8.12, 0]
    ],
    speed: [
      [7.42, 10],
      [8.12, 3]
    ],
    side: -0.3
  });
  desk.slide({
    skid: [
      [11.05, 0.9],
      [11.5, 0]
    ],
    speed: [
      [11.05, 6],
      [11.5, 9]
    ],
    side: 0.4,
    volume: 0.6
  });
  desk.slide({
    skid: [
      [12.75, 0],
      [12.95, 1],
      [13.6, 0.8],
      [13.85, 0]
    ],
    speed: [
      [12.75, 11],
      [13, 6],
      [13.85, 4]
    ],
    side: -0.2
  });
  desk.slide({
    skid: [
      [15.25, 1],
      [15.8, 0]
    ],
    speed: [
      [15.25, 6],
      [15.8, 9]
    ],
    side: 0.4,
    volume: 0.6
  });
  desk.slide({
    skid: [
      [36.1, 0],
      [36.35, 0.9],
      [36.6, 0]
    ],
    speed: [
      [36.1, 11],
      [36.6, 6]
    ],
    volume: 0.7
  });
  desk.slide({
    skid: [
      [43.2, 0.5],
      [43.6, 0.9],
      [44.35, 0]
    ],
    speed: [
      [43.2, 10],
      [44.35, 2]
    ],
    side: -0.4,
    volume: 0.8
  });
}

// Metal, springs, the silencer and the gutka.
function addHits(desk) {
  const RATE = 44100;
  const { random } = desk;
  const crash = () =>
    desk.createSound(createAccidentSamples(RATE, random, { isScooter: false }), RATE);
  const fall = () =>
    desk.createSound(createAccidentSamples(RATE, random, { isScooter: true }), RATE);
  const thump = () => desk.createSound(createPotholeSamples(RATE, random), RATE);
  const backfire = () => desk.createSound(createBackfireSamples(RATE, random), RATE);
  const hit = (sound, at, volume, { deep = volume, ...more } = {}) => {
    desk.play(sound, { at, volume, ...more });
    if (deep) desk.boom({ at, volume: deep * 0.7 });
  };

  hit(crash(), 16.967, 0.6, { deep: 0.3 });
  hit(crash(), 17.947, 1, { rate: 0.75 });
  hit(thump(), 19.7, 0.8, { deep: 0.4 });
  hit(thump(), 20.63, 1);
  hit(thump(), 21.833, 1, { rate: 0.8 });
  hit(backfire(), 28.153, 1.25, { deep: 1.2 });
  hit(backfire(), 29.187, 0.9, { dull: 1500, deep: 0.8 });
  hit(crash(), 34.1, 0.3, { dull: 900, deep: 1.1 });
  hit(crash(), 36.393, 1.1, { rate: 0.8, deep: 1.1 });
  hit(fall(), 37.493, 1, { rate: 0.75 });
  hit(crash(), 42.15, 0.9, { deep: 0.6 });
  hit(thump(), 42.54, 0.8, { deep: 0.4 });
  hit(thump(), PLATE, 0.6, { deep: 1 });
  // Sparks and the bike that slides over the road.
  const scrape = (from, to, volume) =>
    desk.blow({
      pitch: [
        [from, 2600],
        [to, 1500]
      ],
      narrow: 2.5,
      volume: [
        [from, volume],
        [(from + to) / 2, volume * 0.6],
        [to, 0]
      ]
    });
  scrape(17.95, 19.1, 0.3);
  scrape(37.5, 39.4, 0.4);
  // The spit, its splash on the helmet and on the visor, and the glove that wipes twice.
  const splash = (at, volume) => {
    desk.blow({
      pitch: [
        [at, 1500],
        [at + 0.16, 380]
      ],
      narrow: 1.2,
      volume: [
        [at - 0.004, 0],
        [at, volume],
        [at + 0.2, 0]
      ]
    });
    desk.boom({ at, volume: volume * 0.35, from: 200, to: 90, decay: 0.05 });
  };
  desk.blow({
    pitch: [
      [24.42, 2400],
      [24.62, 500]
    ],
    narrow: 1.1,
    side: -0.4,
    volume: [
      [24.42, 0],
      [24.44, 1.1],
      [24.64, 0]
    ]
  });
  splash(24.867, 0.9);
  splash(25.033, 1.3);
  for (const at of [25.85, 26.3])
    desk.blow({
      pitch: [
        [at, 900],
        [at + 0.3, 2100]
      ],
      narrow: 5,
      volume: [
        [at, 0],
        [at + 0.06, 0.9],
        [at + 0.32, 0]
      ]
    });
}

// Air that rushes past at the cuts, in the fall from the sky and in the air above the breaker, and grows before the bang.
function addAir(desk) {
  for (const [at, volume, side] of RUSHES)
    desk.blow({
      pitch: [
        [at - 0.28, 350],
        [at, 2100],
        [at + 0.3, 300]
      ],
      side: [
        [at - 0.28, -side * 0.8],
        [at + 0.3, side * 0.8]
      ],
      volume: [
        [at - 0.28, 0],
        [at - 0.02, volume * 0.45],
        [at + 0.32, 0]
      ]
    });
  desk.blow({
    pitch: [
      [31.5, 260],
      [33, 420],
      [34.08, 1700]
    ],
    volume: [
      [31.5, 0],
      [32.2, 0.35],
      [33.4, 0.5],
      [34.06, 1.3],
      [34.12, 0]
    ]
  });
  desk.blow({
    pitch: [
      [19.8, 500],
      [20.6, 900]
    ],
    volume: [
      [19.75, 0],
      [20.2, 0.3],
      [20.62, 0]
    ]
  });
  desk.blow({
    pitch: [
      [27.2, 200],
      [27.76, 2400]
    ],
    volume: [
      [27.2, 0],
      [27.74, 0.8],
      [27.78, 0]
    ]
  });
}

// A quiet heartbeat under the main word of each title, instead of a rush or a blow (Soham's decision, 31 December 2026).
function addHeartbeats(desk, plan, frameRate, language) {
  for (const { name, from } of plan)
    for (const { lines } of CAPTIONS[language][name] ?? []) {
      const main = lines.find(({ isStrong }) => isStrong);
      if (!main) continue;
      const at = from / frameRate + main.at;
      desk.boom({ ...HEARTBEAT, at: at - HEARTBEAT_GAP, volume: HEARTBEAT.volume * 0.6 });
      desk.boom({ ...HEARTBEAT, at });
    }
}

// The voices, with the engines and the street further back while somebody speaks.
function addVoices(desk, sounds) {
  const quiet = { engines: 0.4, street: 0.5, effects: 0.7 };
  for (const { file, from, to, at, pace = 1, ...line } of LINES) {
    desk.play(sounds[file], { way: 'voices', from, to, at, pace, ...line });
    const end = at + (to - from) / pace;
    for (const [way, share] of Object.entries(quiet)) {
      const { gain } = desk.ways[way];
      gain.setTargetAtTime(share, at - 0.08, 0.04);
      gain.setTargetAtTime(1, end, 0.08);
    }
  }
}

// Puts all sounds of the reel on the desk. `sounds` are the FILES, and `language` that of the titles or nothing.
export function playScore(desk, sounds, { plan, frameRate, language }) {
  addStreet(desk, sounds);
  addEngines(desk, sounds);
  addTyres(desk);
  addAir(desk);
  for (const [at, length, volume] of SWELLS) desk.swell({ at, length, volume });
  for (const { slowMotion } of getCues()) if (slowMotion) desk.slowDown(slowMotion);
  addHits(desk);
  if (language) addHeartbeats(desk, plan, frameRate, language);
  for (const at of HUSHED) desk.hush({ from: at - 0.11, to: at, left: 0.12 });
  desk.hush(BREATH);
  addVoices(desk, sounds);
  const { from, to } = RECORDINGS.trumpet;
  // The passenger waves, and the auto answers.
  desk.play(sounds.horn, {
    at: 43.75,
    from,
    to: Math.min(to, from + 0.7),
    volume: 0.28,
    side: -0.4,
    fade: 0.1
  });
}
