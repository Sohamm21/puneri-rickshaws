// The advertisement of the high beam: 24 seconds from single shots of page/shots/, cut to a beat.
export const AD_BEATS_PER_MINUTE = 140;
export const AD_BEAT = 60 / AD_BEATS_PER_MINUTE;

const say = (words, at, size, move, isStrong = false) => ({
  words,
  at,
  size,
  move,
  isStrong
});

// Each cut: how many `beats` it lasts, which `film` it shows `from` which second of the shot, how it comes in (`way`), its
// `hits` [second of the shot, force], and its `phrases` in the format of captions/index.js, in seconds of the cut.
const CUTS = [
  {
    beats: 4,
    film: 'beamHit',
    from: 0,
    way: 'cut',
    hits: [[0.42, 0.5]],
    phrases: [
      {
        y: 335,
        until: 1.5,
        leave: 'rush',
        lines: [say('High beam.', 0.45, 230, 'slam', true)]
      }
    ]
  },
  {
    beats: 5,
    film: 'beamEyes',
    // A little before the shot, so that one sees who comes.
    from: -0.13,
    way: 'glare',
    hits: [[0.3, 0.4]],
    phrases: [
      // Once the glare has gone, or nobody could read it.
      { leave: 'whip', lines: [say('Drive blind.', 1.2, 230, 'slam', true)] }
    ]
  },
  {
    beats: 4,
    film: 'beamDrift',
    from: 0.3,
    way: 'right',
    hits: [],
    phrases: [
      {
        y: 360,
        leave: 'whip',
        lines: [
          say('Introducing', 0.25, 150, 'fromLeft'),
          say('MH12', 0.6, 260, 'slam', true)
        ]
      }
    ]
  },
  {
    beats: 3,
    film: 'race',
    from: 1.35,
    way: 'left',
    hits: [[1.78, 0.9]],
    phrases: [
      {
        y: 400,
        leave: 'cut',
        lines: [
          say('Online', 0.2, 170, 'fromLeft'),
          say('Multiplayer', 0.43, 230, 'slam', true)
        ]
      }
    ]
  },
  {
    beats: 2,
    film: 'pothole',
    from: 0.2,
    way: 'zoom',
    hits: [[0.6, 0.9]],
    phrases: [{ leave: 'whip', lines: [say('5 minutes.', 0.12, 220, 'slam')] }]
  },
  {
    beats: 3,
    film: 'spitLong',
    from: 0.75,
    way: 'right',
    hits: [],
    phrases: [{ leave: 'cut', lines: [say('They spit.', 0.35, 220, 'fromLeft')] }]
  },
  {
    beats: 3,
    film: 'visor',
    from: 0.72,
    way: 'left',
    hits: [],
    phrases: [{ leave: 'cut', lines: [say('You wipe.', 0.3, 230, 'wipe', true)] }]
  },
  {
    beats: 3,
    film: 'bang',
    from: 0.5,
    way: 'zoom',
    hits: [[0.923, 1.1]],
    phrases: [{ leave: 'rush', lines: [say('You bang.', 0.43, 240, 'blast', true)] }]
  },
  {
    beats: 4,
    film: 'knockdownLong',
    from: 0.42,
    way: 'left',
    hits: [
      [0.863, 1],
      [1.963, 0.8]
    ],
    phrases: [{ leave: 'whip', lines: [say('They drop.', 0.48, 240, 'drop')] }]
  },
  {
    beats: 5,
    film: 'gap',
    from: 0.75,
    way: 'right',
    hits: [[2.45, 0.9]],
    phrases: [
      { until: 1.05, leave: 'cut', lines: [say('Team up.', 0.25, 220, 'fromLeft')] },
      { leave: 'rush', lines: [say('Autos vs bikes.', 1.15, 220, 'slam', true)] }
    ]
  },
  {
    beats: 3,
    film: 'dropLong',
    from: 2.12,
    way: 'cut',
    hits: [],
    phrases: [
      {
        y: 370,
        leave: 'haze',
        lines: [
          say('Beat your', 0.1, 190, 'haze'),
          say('Friends.', 0.35, 260, 'slam', true)
        ]
      }
    ]
  },
  {
    beats: 4,
    film: 'beamChase',
    from: 0,
    way: 'zoom',
    hits: [[0.45, 0.5]],
    phrases: [
      {
        y: 335,
        until: 1.5,
        leave: 'rush',
        lines: [say('Light them up.', 0.5, 220, 'slam', true)]
      }
    ]
  },
  {
    beats: 6,
    film: 'leap',
    from: 0.42,
    way: 'glare',
    hits: [
      [0.44, 1.5],
      [2.83, 1]
    ],
    phrases: [
      {
        y: 370,
        leave: 'rush',
        lines: [
          say('Win twice.', 0.8, 190, 'slam'),
          say('Raja of Pune.', 1.3, 230, 'slam', true)
        ]
      }
    ]
  },
  {
    beats: 8,
    film: 'ending',
    from: 0.05,
    way: 'zoom',
    hits: [[0.37, 0.6]],
    phrases: [
      {
        y: 1480,
        leave: 'none',
        lines: [say('Free. No download.', 1.3, 170, 'slam', true)]
      }
    ]
  }
];

// Every cut with its seconds in the advertisement, as { film, from, way, phrases, start, end, hits }, where a hit is
// { at, force }.
export function planAd() {
  let beat = 0;
  return CUTS.map(({ beats, hits, ...cut }) => {
    const start = beat * AD_BEAT;
    beat += beats;
    return {
      ...cut,
      start,
      end: beat * AD_BEAT,
      hits: hits.map(([second, force]) => ({ at: start + second - cut.from, force }))
    };
  });
}
