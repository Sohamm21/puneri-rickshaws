import { createArchPath } from './archCurve.js';
import { FONT } from '../../world/street/signAtlas.js';

const LETTER_COLOUR = '#1b2350';
const LETTER_SIDE_COLOUR = '#8a8d99';
// How many pixels the letters seem to stand out from the arch.
const LETTER_DEPTH = 3;
// Marathi letters hang from a line at about this share of their size.
const HEADLINE = 0.62;

// From the top. `size` is the height of the font in metres, `span` the most room along the curve, and
// `share` says where in the thickness of the arch the line runs that the letters hang from or stand on.
const ROWS = [
  { text: 'डेक्कन एज्युकेशन सोसायटी पुणे', size: 0.19, span: 3, share: 0.945, hangs: true },
  { text: 'फर्ग्युसन महाविद्यालय', size: 0.54, span: 5.4, share: 0.73, hangs: true },
  {
    text: 'DECCAN EDUCATION SOCIETY, PUNE',
    size: 0.21,
    span: 4.3,
    share: 0.36,
    spacing: 0.02
  },
  { text: 'FERGUSSON COLLEGE', size: 0.46, span: 5.2, share: 0.1, spacing: 0.035 }
];

// Splits a text into pieces that may be turned one by one. Marathi letters that join, such as those in
// "र्ग्यु", stay together with their vowel signs, or they would be drawn wrongly.
export function splitIntoLetters(text) {
  return text.match(/(?:\p{L}\p{M}*\u094D)*\p{L}\p{M}*|./gu);
}

// Spreads a row evenly to both sides of the crown. `measure` gives the width of a piece in metres.
// A row that is too long gets a `scale` below 1.
export function layOutRow({ text, span, share, spacing = 0 }, measure) {
  const letters = splitIntoLetters(text);
  const widths = letters.map((letter) => measure(letter) + spacing);
  const length = widths.reduce((sum, width) => sum + width, 0);
  const scale = Math.min(1, span / length);
  const placeAt = createArchPath(share);
  let start = (-length * scale) / 2;
  const places = letters.map((letter, i) => {
    const width = widths[i] * scale;
    const place = { letter, ...placeAt(start + width / 2) };
    start += width;
    return place;
  });
  return { scale, places };
}

// Draws the name along the arch. The context must have its origin in the middle between the feet.
export function drawArchLettering(context, pixelsPerMetre) {
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  for (const row of ROWS) {
    const setFont = (scale) => {
      const family = row.hangs ? FONT : `Arial, ${FONT}`;
      context.font = `bold ${row.size * scale * pixelsPerMetre}px ${family}`;
    };
    setFont(1);
    const measure = (letter) => context.measureText(letter).width / pixelsPerMetre;
    const { scale, places } = layOutRow(row, measure);
    setFont(scale);
    const drop = row.hangs ? HEADLINE * row.size * scale * pixelsPerMetre : 0;
    // The sides of all letters come first, so that none covers the front of the one before.
    for (let depth = LETTER_DEPTH; depth >= 0; depth--) {
      context.fillStyle = depth === 0 ? LETTER_COLOUR : LETTER_SIDE_COLOUR;
      for (const { letter, x, y, angle } of places) {
        context.save();
        context.translate(x * pixelsPerMetre + depth, -y * pixelsPerMetre + depth);
        context.rotate(-angle);
        context.fillText(letter, 0, drop);
        context.restore();
      }
    }
  }
}
