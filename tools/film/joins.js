// How each shot of the reel goes over into the next one, and why. Each effect comes out of what is in the picture:
// - `pass`: something dark goes by close to the lens, and behind it is the next shot. `way` is 1 to the right.
// - `whip`: the camera swings away and arrives in the next shot. `isUp` swings it over the roofs.
// - `veil`: the dust or smoke in front of the lens thins out over the next shot.
// - `flare`: a low light hits the lens, from one place (`from`) to that of a light of the next shot (`to`).
// - `sparks`: the sparks go on flying across the cut, away from `from`.
// - `dive`: the camera goes on into the dark at `from`, and the next shot comes out of it.
// - `dark`: the next shot comes out of the darkness in which the last one ended.
// - `smoke`: smoke rolls over the lens and away again.
// - `cut`: a hard cut.
// `before` and `after` are the pictures it takes on both sides of the cut. Places are shares of the picture.
export const JOINS = {
  // The flight passes one more tree close by, and behind it the auto slides out of the lane.
  driftLong: { kind: 'pass', way: -1, before: 4, after: 4, column: 0.06 },
  // The newspaper over the lens, and the slide swings on to Goodluck.
  haggle: { kind: 'whip', way: 1, before: 4, after: 4 },
  // He leaves her in his dust, and out of it comes the next chase.
  steal: { kind: 'veil', before: 0, after: 8 },
  // The low sun breaks through the dust of the thief: the race drives straight into it.
  race: {
    kind: 'flare',
    before: 7,
    after: 8,
    from: [0.7, 0.42],
    to: [0.5, 0.42],
    colour: [255, 205, 140],
    strength: 0.68,
    haze: 0.34
  },
  // The sparks of the two autos fly on into the jump.
  breaker: { kind: 'sparks', before: 5, after: 7, from: [0.48, 0.66] },
  // It lands and drives off to the right, behind a tree at the edge of the road.
  pothole: { kind: 'pass', way: 1, before: 4, after: 4, column: 0.72 },
  spitLong: { kind: 'whip', way: 1, before: 4, after: 4 },
  // What was spat arrives. The cut is the hit, so it stays hard.
  visor: { kind: 'cut' },
  // The hand in front of the visor is black, and the evening comes out of it.
  bang: { kind: 'dark', before: 0, after: 5 },
  // The camera is swallowed by the black smoke, and the same bang tears it open from inside the auto.
  soot: { kind: 'dive', before: 6, after: 3, from: [0.42, 0.54] },
  // Out of the smoke, up over the roofs.
  dropLong: { kind: 'whip', way: 1, isUp: true, before: 4, after: 4 },
  // The fall does not stop: it goes on into the black back of the auto.
  knockdownLong: { kind: 'dive', before: 7, after: 4, from: [0.52, 0.62] },
  gap: { kind: 'whip', way: 1, before: 4, after: 4 },
  // The head lamp of the bike hits the lens, and what is left of it is the street lamp over the girl.
  wave: {
    kind: 'flare',
    before: 5,
    after: 9,
    from: [0.52, 0.5],
    to: [0.63, 0.27],
    colour: [255, 208, 150],
    strength: 0.75,
    haze: 0.16
  },
  // The smoke of the braking tyres rolls over the lens, and the plate lands out of it.
  ending: { kind: 'smoke', before: 9, after: 11 }
};
// Pictures at the beginning of a clip that the reel leaves out. The clip of dropLong was filmed one beat longer than its
// place in reel.js.
export const LEFT_OUT = { dropLong: 21 };
// Where a clip runs faster: `extra` pictures of it go by within the first `pictures` of the shot, or the last ones. The
// flight over FC Road starts fast and settles as the title comes, and the thief is gone faster than he came.
export const RUSH = {
  fcroad: { extra: 14, pictures: 21 },
  steal: { extra: 6, pictures: 16, isAtEnd: true }
};
// How much light, colour and warmth a shot gets so that it matches its neighbours. `stretches` are seconds of the shot with
// numbers of their own, and `depth` says how deep the shadows are.
export const GRADES = {
  // The haze over the roofs would look flat in the very first picture.
  fcroad: { light: 0.97, colour: 1.12, depth: 0.6 },
  race: { light: 1.1 },
  pothole: { light: 1.14 },
  ending: { light: 1.06 },
  steal: { stretches: [{ from: 2.2, to: 3.23, light: 1.28, colour: 0.96 }] }
};
