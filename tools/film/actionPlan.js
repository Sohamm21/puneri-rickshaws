// The action reel: 25 seconds without titles, cut from the finished first reel and two shots of its own.
export const ACTION_BEATS_PER_MINUTE = 152;
const BEAT = 60 / ACTION_BEATS_PER_MINUTE;
// How many beats each cut lasts, which film it is from, at which second of that film it starts, how fast it runs, and how
// it comes in.
const CUTS = [
  [4, 'reel', 2.95, 1, 'fade'],
  [2, 'reel', 16.4, 1, 'right'],
  [2, 'reel', 27.32, 0.95, 'left'],
  [4, 'reel', 32.75, 1, 'zoom'],
  [2, 'reel', 4.95, 1.2, 'right'],
  [8, 'poster', 0.9 - 2 * BEAT, 1, 'flash'],
  [2, 'reel', 17.8, 1, 'left'],
  [2, 'reel', 19.95, 1, 'zoom'],
  [4, 'reel', 36.08, 1, 'right'],
  [2, 'reel', 23.98, 1.1, 'left'],
  [2, 'reel', 25.03, 1, 'zoom'],
  [3, 'reel', 28.153 - BEAT, 1, 'right'],
  [9, 'leap', 0.045, 1, 'flash'],
  [6, 'reel', 40.35, 1, 'left'],
  [1, 'reel', 6.35, 1, 'right'],
  [1, 'reel', 18.3, 1, 'left'],
  [1, 'reel', 37.42, 1, 'right'],
  [1, 'reel', 21.75, 1, 'zoom'],
  [8, 'reel', 45.6 - BEAT, 1, 'zoom']
];
// The hits of each film: [second, force]. They are found again wherever a cut shows them.
const HITS = {
  reel: [
    [17.947, 1],
    [20.63, 0.8],
    [21.833, 0.9],
    [24.867, 0.6],
    [28.153, 1.2],
    [34.1, 0.6],
    [36.393, 1.2],
    [37.493, 0.9],
    [42.15, 1],
    [45.6, 1]
  ],
  poster: [[0.9, 1.5]],
  leap: [
    [0.44, 1.5],
    [2.83, 1]
  ]
};

// Every cut with its seconds in the action reel, as { film, from, speed, way, start, end, hits }, where a hit is
// { at, force }.
export function planAction() {
  let beat = 0;
  return CUTS.map(([beats, film, from, speed, way]) => {
    const start = beat * BEAT;
    beat += beats;
    const end = beat * BEAT;
    const until = from + (end - start) * speed;
    const hits = HITS[film]
      .filter(([second]) => second >= from && second < until)
      .map(([second, force]) => ({ at: start + (second - from) / speed, force }));
    return { film, from, speed, way, start, end, hits };
  });
}

// The force from which on a hit is an explosion.
export const EXPLOSION = 1.2;
export const ACTION_BEAT = BEAT;
