// The paint of each bike of BIKE_LOOKS in shared/looks.js, by the names of paint.js: `gloss` is the black paint of the
// classic one and `body` the yellow one. A `finish` is [roughness, metalness], and `wear` that of wornPaint.js. What
// is left out is as on the classic one.
const PAINTS = {
  classic: {},
  electric: {
    gloss: { colour: 0xe4e9e6, finish: [0.2, 0] },
    body: { colour: 0x0e7f7a },
    rim: { colour: 0x353d41, finish: [0.4, 0.5] },
    seat: { colour: 0x2a3437 },
    silencer: { colour: 0x59646a },
    engine: { colour: 0x3a4144 }
  },
  college: {
    gloss: { colour: 0xa9131c, finish: [0.14, 0] },
    body: { colour: 0xe9e6dd },
    rim: { colour: 0x1c1d20, finish: [0.4, 0.5] },
    metal: { colour: 0xb58b35, finish: [0.3, 0.9] },
    silencer: { colour: 0x2b2c2f, finish: [0.45, 0.6] },
    seat: { colour: 0x1b1a1b }
  },
  night: {
    gloss: { colour: 0x0f2562, finish: [0.12, 0] },
    body: { colour: 0xa9b6c8, finish: [0.32, 0.7] },
    rim: { colour: 0xb4b9c0, finish: [0.2, 1] },
    seat: { colour: 0x6b3f22 },
    dark: { colour: 0x2c190d }
  },
  royal: {
    gloss: { colour: 0x7a0f40, finish: [0.13, 0] },
    body: { colour: 0xb98a3c, finish: [0.24, 1] },
    metalDark: { colour: 0xa67b36, finish: [0.3, 1] },
    steel: { colour: 0xb98a3c, finish: [0.28, 1] },
    rim: { colour: 0xc7c9cb, finish: [0.16, 1] },
    seat: { colour: 0x0a4a43 },
    dark: { colour: 0xb98a3c }
  },
  old: {
    gloss: { colour: 0x66806a, finish: [0.64, 0], wear: 1 },
    body: { colour: 0xb39a5c, finish: [0.7, 0], wear: 0.8 },
    rim: { colour: 0x5b5046, finish: [0.7, 0.5] },
    steel: { colour: 0x7d7063, finish: [0.6, 0.6] },
    chrome: { colour: 0x92887b, finish: [0.45, 0.8] },
    silencer: { colour: 0x7a6250, finish: [0.65, 0.6] },
    engine: { colour: 0x55524c },
    seat: { colour: 0x4a3f38, finish: [0.75, 0] }
  }
};

// The helmet of the rider, with the band over its top, the rim and the flowers that some have, the piping on his collar,
// and the flash that says BIKE TAXI.
const RIDER_AND_FLASH = {
  classic: { helmet: 0xf2ab05, piping: 0xf2ab05, flash: '#f5b400', ink: '#15161a' },
  electric: { helmet: 0xe4e9e6, piping: 0x16a39c, flash: '#0e7f7a', ink: '#f4f7f3' },
  college: { helmet: 0xb0141d, piping: 0xe9e6dd, flash: '#f0ede4', ink: '#8e0f17' },
  night: {
    helmet: 0x1c3a86,
    piping: 0xa9b6c8,
    stripe: 0x1c3a86,
    flower: 0xf4f2e8,
    flash: '#b7c4d6',
    ink: '#0d1b45'
  },
  royal: {
    helmet: 0x0a5a52,
    piping: 0xc4954a,
    stripe: 0xc4954a,
    rim: 0xc4954a,
    flash: '#d3a653',
    ink: '#5c0b30'
  },
  old: { helmet: 0xa8552a, piping: 0xb39a5c, flash: '#c4a75e', ink: '#2b2a24' }
};

// The paint of a bike by its id.
export const getBikePaint = (id) => PAINTS[id] ?? PAINTS.classic;
// { helmet, piping, flash, ink } of a bike by its id.
export const getRiderPaint = (id) => RIDER_AND_FLASH[id] ?? RIDER_AND_FLASH.classic;
