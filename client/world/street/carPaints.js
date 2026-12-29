import { easeBetween, lerp } from '../../../shared/math.js';
import { clip, edgeOf, line, polygon, roundLine } from './paintBoard.js';

// What the parts in the picture of a car are made of, for paintBoard.js. Colours are from 0 to 255.
export const BLACK = [8, 9, 10];
export const PLASTIC = { colour: [27, 28, 30], roughness: 0.72 };
export const RUBBER = { colour: [14, 15, 16], roughness: 0.6 };
export const GLOSS = { colour: [10, 11, 13], roughness: 0.12 };
export const CHROME = { colour: [205, 208, 210], roughness: 0.16, metalness: 1 };
export const SKID_PLATE = { colour: [150, 153, 156], roughness: 0.4, metalness: 0.7 };
const SHADOW = { colour: [0, 0, 0], roughness: 0.5 };
const DUST = { colour: [128, 110, 86], roughness: 0.9 };

// Metres above the sill that the dirt reaches.
const DIRT_HEIGHT = 0.32;
const GAP_WIDTH = 0.0074;
// How round the corners of doors and lids are.
const GAP_CORNER = 0.07;

// The narrow gap between two panels, whose edges are a little rounded.
export function drawGap(area, corners, width = GAP_WIDTH) {
  const points = roundLine(corners, GAP_CORNER);
  area.paint(line(points, width * 4), {
    ...SHADOW,
    opacity: (x, y, away) => 0.3 * Math.min(1, -away / (width * 1.5)),
    rise: -0.0022,
    bevel: width * 1.6
  });
  area.paint(line(points, width), {
    ...SHADOW,
    opacity: 0.94
  });
}

// Dust from the road and less light from the sky, the lower the more.
export function dirtyBottom(area, sill) {
  const bottom = { bounds: [-2, 0, 2, sill + DIRT_HEIGHT], distance: () => -1 };
  area.paint(bottom, {
    ...SHADOW,
    opacity: (x, y) => 0.38 * (1 - easeBetween(sill - 0.05, sill + DIRT_HEIGHT, y))
  });
  area.paint(bottom, {
    ...DUST,
    opacity: (x, y) => 0.3 * (1 - easeBetween(sill, sill + 0.24, y))
  });
}

// The ledge above a bumper, which lies in the shade of the panel above it and gathers dust.
export function shadeLedge(area, y, from, to) {
  area.paint(
    line(
      [
        [from, y + 0.014],
        [to, y + 0.014]
      ],
      0.05
    ),
    {
      ...SHADOW,
      opacity: (x, atY) => 0.42 * (1 - Math.min(1, Math.abs(atY - y - 0.012) / 0.024))
    }
  );
}

// Dark glass in a black surround. It gets lighter towards the top, where the sky shows through, and `outline` is
// that of the surround.
export function drawGlass(area, outline, { radius = 0.03, border = 0.022, addInside }) {
  const surround = polygon(outline, radius);
  const [, bottom, , top] = surround.bounds;
  area.paint(edgeOf(surround, 0.012), { ...SHADOW, opacity: 0.5 });
  area.paint(surround, { ...GLOSS, rise: -0.005, bevel: 0.014 });
  const pane = clip(surround, surround, border);
  const getColour = (x, y) => {
    const up = easeBetween(bottom, top, y);
    return [lerp(17, 52, up), lerp(22, 64, up), lerp(26, 70, up)];
  };
  area.paint(pane, { colour: getColour, roughness: 0.05 });
  addInside?.(pane);
  return pane;
}

// What fills an opening in the bodywork, as [colour, height] rules by `style`.
const FILLINGS = {
  slats: {
    colour: (x, y) => (Math.sin(y * 262) > 0.1 ? [38, 40, 42] : [5, 5, 6]),
    rise: (x, y) => 0.005 * Math.sin(y * 262)
  },
  mesh: {
    colour: (x, y) => {
      const isBar =
        Math.abs(Math.sin((x + y * 1.4) * 118)) < 0.36 ||
        Math.abs(Math.sin((x - y * 1.4) * 118)) < 0.36;
      return isBar ? [44, 46, 48] : [3, 3, 4];
    },
    rise: 0
  },
  plain: { colour: [12, 13, 14], rise: 0 }
};

// A dark opening that lies deep in the bodywork, behind a black edge.
export function drawOpening(area, { outline, radius, style }) {
  const opening = polygon(outline, radius);
  area.paint(edgeOf(opening, 0.016), { ...SHADOW, opacity: 0.35 });
  area.paint(opening, { ...PLASTIC, rise: -0.028, bevel: 0.018 });
  const { colour, rise } = FILLINGS[style];
  area.paint(clip(opening, opening, 0.012), {
    colour,
    rise,
    roughness: 0.42
  });
  // The top edge throws a shadow into it.
  const [, , , top] = opening.bounds;
  area.paint(clip(opening, opening, 0.004), {
    ...SHADOW,
    opacity: (x, y) => 0.75 * easeBetween(top - 0.07, top, y)
  });
}
