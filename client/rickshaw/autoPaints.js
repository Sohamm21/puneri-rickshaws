// The paint of each auto of AUTO_LOOKS in shared/looks.js, by the names of materials.js. A `finish` is [roughness,
// metalness], and `wear` that of wornPaint.js. What is left out is as on the classic one. `yellow` is what is yellow on the classic one: the frame of the windscreen and the bumper.
const PAINTS = {
  classic: {},
  electric: {
    paint: { colour: 0xe3e8e4, finish: [0.24, 0] },
    yellow: { colour: 0x0e7f7a },
    hood: { colour: 0x17494c },
    trim: { colour: 0x30383b },
    seat: { colour: 0x2b4148 }
  },
  wedding: {
    paint: { colour: 0xe6d8b6, finish: [0.26, 0] },
    yellow: { colour: 0x861420 },
    hood: { colour: 0xd8c8a2 },
    trim: { colour: 0x3a2c26 },
    seat: { colour: 0x8a1c28 }
  },
  night: {
    paint: { colour: 0x1b49a8, finish: [0.16, 0] },
    yellow: { colour: 0x2a62c6 },
    hood: { colour: 0x1d3f86 },
    trim: { colour: 0x1e232e },
    seat: { colour: 0xd8cdb2 }
  },
  royal: {
    paint: { colour: 0x0a5a50, finish: [0.16, 0] },
    yellow: { colour: 0x8a1248, finish: [0.24, 0] },
    hood: { colour: 0x86154a, finish: [0.62, 0] },
    trim: { colour: 0x2b211d },
    seat: { colour: 0x1f5a45 },
    chrome: { colour: 0xb98a3c, finish: [0.24, 1] }
  },
  old: {
    paint: { colour: 0x45443f, finish: [0.68, 0], wear: 1 },
    yellow: { colour: 0xc1923a, finish: [0.66, 0], wear: 1 },
    hood: { colour: 0x55524a, finish: [0.92, 0] },
    trim: { colour: 0x37342f, finish: [0.85, 0] },
    seat: { colour: 0x5d3c34, finish: [0.8, 0] },
    chrome: { colour: 0x857a6d, finish: [0.6, 0.7] }
  }
};

// The colours of the text on the hood: of the letters and beside them.
const TEXT_COLOURS = {
  classic: { ink: '#f5b400', shade: '#8c1d12' },
  electric: { ink: '#f2f5ef', shade: '#0b2123' },
  wedding: { ink: '#9a1524', shade: '#e08a1e' },
  night: { ink: '#f4ecd6', shade: '#0b1b42' },
  royal: { ink: '#f0c766', shade: '#3a0520' },
  old: { ink: '#e2d3a4', shade: '#2e241b', scuffs: 420 }
};

// The colour of the canvas of the classic hood, as in materials.js.
const CLASSIC_HOOD = 0x2b2d2f;
const toStyle = (colour) => `#${colour.toString(16).padStart(6, '0')}`;

// The paint of an auto by its id.
export const getAutoPaint = (id) => PAINTS[id] ?? PAINTS.classic;

// What drawSign of signwriting.js needs for the text on the back of an auto.
export function getTextColours(id) {
  const ground = toStyle(getAutoPaint(id).hood?.colour ?? CLASSIC_HOOD);
  return { ground, ...(TEXT_COLOURS[id] ?? TEXT_COLOURS.classic) };
}

// The dashboard and the handlebar take the paint of the body along, by the names of cockpitColours.js.
const INSIDES = {
  classic: {},
  electric: { beige: { colour: 0xb9c2be }, body: { colour: 0x0e6f6b } },
  wedding: { beige: { colour: 0xc9b48c }, body: { colour: 0x74121c } },
  night: { beige: { colour: 0xcfc5ac }, body: { colour: 0x1b49a8 } },
  royal: { beige: { colour: 0x7a1743 }, body: { colour: 0x0a5a50 } },
  old: { beige: { colour: 0x8b7c69 }, body: { colour: 0x3a3833, finish: [0.7, 0] } }
};
export const getInsidePaint = (id) => INSIDES[id] ?? INSIDES.classic;
