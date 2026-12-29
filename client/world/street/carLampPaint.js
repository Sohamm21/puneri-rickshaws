import { clamp } from '../../../shared/math.js';
import { BLACK } from './carPaints.js';
import { circle, clip, edgeOf, line, polygon } from './paintBoard.js';

const LENS_ROUGHNESS = 0.06;
// The dark rim round the glass, and the dark lines between its parts.
const RIM = 0.006;
const DIVIDER = 0.0045;
// Radians for each metre, for the ribs and facets moulded into the glass.
const RIBS = 520;
const FACETS = 330;

const DEEP_RED = [74, 3, 5];
const BRAKE_RED = [196, 14, 12];
const PALE_RED = [142, 8, 9];
const LIGHT_LINE = [255, 74, 52];
const AMBER = [226, 104, 8];
const CLEAR = [176, 181, 184];
const HOUSING = [15, 17, 19];
const REFLECTOR = [214, 218, 220];

const facet = (x, y) => 0.0005 * Math.sin(x * FACETS) * Math.sin(y * FACETS);
const rib = (x) => 0.0002 * Math.sin(x * RIBS);
const times = (colour, amount) => colour.map((value) => value * amount);

// One coloured part of a lamp, with a dark line round it.
function paintPart(area, lens, points, { colour, rise }) {
  const part = clip(polygon(points, 0.008), lens, RIM + 0.002);
  area.paint(part, {
    colour: (x, y) => times(colour, 0.9 + 200 * rise(x, y)),
    roughness: LENS_ROUGHNESS,
    rise
  });
  area.paint(clip(edgeOf(part, DIVIDER), lens, RIM), {
    colour: BLACK,
    roughness: 0.2,
    rise: -0.001
  });
}

// Black rim round the glass, which hides the gap to the bodywork.
function paintRim(area, lens) {
  area.paint(
    { bounds: null, distance: (x, y) => -RIM - lens.distance(x, y) },
    {
      colour: BLACK,
      roughness: 0.35
    }
  );
}

// A tail lamp: dark red glass over a bright brake lamp, lines of light, an indicator and a clear reversing lamp.
export function paintTailLamp(area, { outline, radius, brake, rings, amber, clear }) {
  const lens = polygon(outline, radius);
  area.paint(
    { bounds: null, distance: () => -1 },
    {
      colour: (x) => times(DEEP_RED, 1 + 500 * rib(x)),
      roughness: LENS_ROUGHNESS,
      rise: rib
    }
  );
  paintPart(area, lens, brake, { colour: BRAKE_RED, rise: facet });
  paintPart(area, lens, amber, { colour: AMBER, rise: rib });
  paintPart(area, lens, clear, { colour: CLEAR, rise: rib });
  for (const ring of rings) {
    area.paint(clip(line(ring, 0.026), lens, RIM + 0.003), {
      colour: PALE_RED,
      roughness: LENS_ROUGHNESS
    });
    area.paint(clip(line(ring, 0.012), lens, RIM + 0.003), {
      colour: LIGHT_LINE,
      roughness: LENS_ROUGHNESS,
      rise: 0.002,
      bevel: 0.006
    });
  }
  paintRim(area, lens);
}

// A bowl that mirrors its surroundings, with a bulb or a round lens in the middle.
function paintBowl(area, lens, { at: [x, y], radius, isProjector = false }) {
  const getAway = (atX, atY) => Math.hypot(atX - x, atY - y);
  area.paint(clip(circle(x, y, radius + 0.006), lens, RIM), {
    colour: [96, 100, 104],
    roughness: 0.2,
    metalness: 1
  });
  area.paint(clip(circle(x, y, radius), lens, RIM), {
    colour: (atX, atY) =>
      times(
        REFLECTOR,
        0.62 + 0.38 * Math.abs(Math.sin(Math.atan2(atY - y, atX - x) * 6))
      ),
    roughness: 0.14,
    metalness: 0.75,
    rise: (atX, atY) => (0.32 * getAway(atX, atY) ** 2) / radius
  });
  const core = radius * (isProjector ? 0.68 : 0.3);
  area.paint(clip(circle(x, y, core + 0.005), lens, RIM), {
    colour: BLACK,
    roughness: 0.2
  });
  area.paint(clip(circle(x, y, core), lens, RIM), {
    colour: isProjector
      ? (atX, atY) => times([120, 134, 146], 0.45 + 0.75 * clamp((atY - y) / core, 0, 1))
      : [240, 242, 238],
    roughness: 0.03,
    rise: (atX, atY) => (-0.5 * getAway(atX, atY) ** 2) / core
  });
}

// A head lamp: a dark housing behind clear glass, with bright bowls, an amber corner and a line of light.
export function paintHeadLamp(area, { outline, radius, bowls, amber, strip }) {
  const lens = polygon(outline, radius);
  area.paint(
    { bounds: null, distance: () => -1 },
    {
      colour: HOUSING,
      roughness: LENS_ROUGHNESS
    }
  );
  // A silver ledge inside, along the edge.
  area.paint(clip(edgeOf(lens, 0.036), lens, RIM), {
    colour: [104, 109, 113],
    roughness: 0.22,
    metalness: 0.8,
    rise: (x, y, away) => 0.35 * away
  });
  if (amber) {
    const part = clip(polygon(amber, 0.01), lens, 0.014);
    area.paint(part, {
      colour: (x) => times(AMBER, 0.9 + 400 * rib(x)),
      roughness: LENS_ROUGHNESS,
      rise: rib
    });
    area.paint(clip(edgeOf(part, DIVIDER), lens, RIM), { colour: BLACK, roughness: 0.2 });
  }
  for (const bowl of bowls) paintBowl(area, lens, bowl);
  if (strip) {
    area.paint(clip(line(strip, 0.013), lens, RIM), {
      colour: [238, 242, 246],
      roughness: LENS_ROUGHNESS,
      rise: 0.002,
      bevel: 0.006
    });
  }
  paintRim(area, lens);
}
