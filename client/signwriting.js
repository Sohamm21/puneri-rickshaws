import signFontFile from './ui/fonts/khand-bold.woff2';

// Text as a signwriter paints it: large letters with a shade beside them, straight, rising across the middle, arched or in a
// wave.

export const SIGN_FONT =
  '"MH12 Sign", "Nirmala UI", "Noto Sans Devanagari", Arial, sans-serif';
// Letters are measured at this size.
const MEASURED = 100;
// Letters get at most so much narrower before they get smaller.
const NARROWEST = 0.74;
// Share of the height of a line between two lines, and for the shade.
const LINE_GAP = 0.16;
const SHADE = 0.055;
// The most that short words fill of the height.
const MOST_LETTER = 0.62;
// How far the text goes up or down, as a share of its width, but at most of the height there is.
const MOST_BEND = 0.5;
const BENDS = { straight: 0, diagonal: 0, arch: 0.13, wave: 0.085 };
// How steeply the line of a diagonal text rises, in radians, and how narrow its letters get. It has to reach from one
// corner to the other, and with higher letters or a steeper line it would be shorter.
const DIAGONAL = { angle: (25 / 180) * Math.PI, narrowest: 1 };
// How high the text is at a share from 0 to 1 along it, from 0 to 1.
const CURVES = {
  straight: () => 0,
  diagonal: () => 0,
  arch: (share) => 1 - (2 * share - 1) ** 2,
  wave: (share) => 0.5 + 0.5 * Math.sin(share * Math.PI * 2)
};

let fontReady = null;

// Loads the Marathi letters of the landing page for pictures. Resolves to whether they came.
export function loadSignFont() {
  if (typeof FontFace === 'undefined') return Promise.resolve(false);
  fontReady ??= new FontFace('MH12 Sign', `url(${signFontFile})`).load().then(
    (font) => {
      document.fonts.add(font);
      return true;
    },
    () => false
  );
  return fontReady;
}

// All ways to put the words on one or two lines.
function listLines(text) {
  const words = text.split(' ');
  const splits = words
    .slice(1)
    .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  return [[text], ...splits];
}

// How long a line of a height can be inside { width, height } if it is turned by `angle`. Its corners count.
function getRoom({ width, height }, lineHeight, angle) {
  if (angle === 0) return width;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return Math.min((width - lineHeight * sin) / cos, (height - lineHeight * cos) / sin);
}

// The largest size for some lines, or null if there is nothing to see.
function fitLines(lines, style, area, measure) {
  const sizes = lines.map(measure);
  const widest = Math.max(...sizes.map((size) => size.width)) / MEASURED + SHADE;
  const ascent = Math.max(...sizes.map((size) => size.ascent)) / MEASURED;
  const descent = Math.max(...sizes.map((size) => size.descent)) / MEASURED;
  const lineHeight = ascent + descent;
  if (!(widest > SHADE) || !(lineHeight > 0)) return null;
  const linesHeight = lineHeight * (lines.length + LINE_GAP * (lines.length - 1)) + SHADE;
  const { angle, narrowest } =
    style === 'diagonal' ? DIAGONAL : { angle: 0, narrowest: NARROWEST };
  const describe = (size) => {
    const room = Math.max(0, getRoom(area, linesHeight * size, angle));
    const squeeze = Math.min(1, room / (widest * size));
    const textWidth = widest * size * squeeze;
    const bend = Math.min(BENDS[style] * textWidth, MOST_BEND * area.height);
    return { size, squeeze, textWidth, bend, total: linesHeight * size + bend };
  };
  let fitted = describe(Math.min(area.height * MOST_LETTER, area.height) / linesHeight);
  while (fitted.squeeze < narrowest || fitted.total > area.height * 1.0001)
    fitted = describe(fitted.size * 0.98);
  return { lines, ascent, descent, angle, ...fitted };
}

// How to paint `text` as large as it fits into { width, height }: { lines, size, squeeze, textWidth, bend, angle,
// ascent, descent }, or null for no text. `measure(line)` gives the { width, ascent, descent } of a line in letters of size 100.
export function layoutText(text, style, area, measure) {
  if (!text) return null;
  // A diagonal text is one line, right across the middle.
  const choices = style === 'diagonal' ? [[text]] : listLines(text);
  const layouts = choices
    .map((lines) => fitLines(lines, style, area, measure))
    .filter(Boolean);
  // Two lines are harder to read, so they have to be clearly larger.
  const score = ({ lines, size, squeeze }) =>
    size * Math.sqrt(squeeze) * (lines.length > 1 ? 0.8 : 1);
  return layouts.reduce(
    (best, layout) => (!best || score(layout) > score(best) ? layout : best),
    null
  );
}

// How far from its lowest place the text stands at `share` along it, in the units of the layout.
export function getRise(style, share, bend) {
  return CURVES[style](share) * bend;
}

const setFont = (context, size) => {
  context.font = `bold ${size}px ${SIGN_FONT}`;
};

function createMeasure(context) {
  return (line) => {
    setFont(context, MEASURED);
    const box = context.measureText(line);
    return {
      width: Math.max(
        box.width,
        box.actualBoundingBoxLeft + box.actualBoundingBoxRight || 0
      ),
      ascent: box.actualBoundingBoxAscent,
      descent: box.actualBoundingBoxDescent
    };
  };
}

// Paints the lines straight, in the middle of `context`.
function writeLines(context, { lines, size, squeeze, ascent, descent, angle }, colours) {
  const { width, height } = context.canvas;
  const lineHeight = (ascent + descent) * size;
  const step = lineHeight * (1 + LINE_GAP);
  const top = (height - lineHeight - step * (lines.length - 1)) / 2;
  const shade = SHADE * size;
  const write = (across, down, colour) => {
    context.fillStyle = colour;
    lines.forEach((line, i) => {
      context.save();
      context.translate(width / 2, height / 2);
      context.rotate(-angle);
      context.translate(across, top + i * step + ascent * size + down - height / 2);
      context.scale(squeeze, 1);
      context.fillText(line, 0, 0);
      context.restore();
    });
  };
  setFont(context, size);
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  // Several times, so that the shade is solid from the letter to its end.
  for (const share of [1, 0.66, 0.33])
    write(shade * (share - 0.5), shade * (share - 0.5), colours.shade);
  write(-shade / 2, -shade / 2, colours.ink);
}

// Takes thin streaks out of the letters, where the paint has come off.
function scuff(context, amount) {
  const { width, height } = context.canvas;
  context.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < amount; i++) {
    // Spread evenly without chance, so that everybody sees the same.
    const x = ((i * 0.61803) % 1) * width;
    const y = ((i * 0.41421 + 0.2) % 1) * height;
    context.fillStyle = `rgba(0, 0, 0, ${0.35 + 0.5 * ((i * 0.7321) % 1)})`;
    context.fillRect(x, y, 6 + ((i * 7) % 34), 1 + (i % 3));
  }
  context.globalCompositeOperation = 'source-over';
}

let sheet = null;

// Paints `text` into the middle of the part { x, y, width, height } of a picture, with nothing around it. `colours` are
// { ink, shade, scuffs }, and `share` is how much of the width and height of the part the letters may take.
export function drawSign(
  context,
  { text, style, colours, part, share = { width: 0.94, height: 0.94 } }
) {
  const { x: left, y: top, width, height } = part;
  if (!text) return;
  sheet ??= document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const flat = sheet.getContext('2d');
  const area = { width: width * share.width, height: height * share.height };
  const layout = layoutText(text, style, area, createMeasure(flat));
  if (!layout) return;
  writeLines(flat, layout, colours);
  if (colours.scuffs) scuff(flat, colours.scuffs);
  const { textWidth, bend } = layout;
  if (bend === 0) {
    context.drawImage(sheet, left, top);
    return;
  }
  // Moves the letters up and down in narrow slices. Set along a curve one by one, Marathi letters would lose the line
  // that joins them.
  const from = (width - textWidth) / 2;
  const slice = 1;
  for (
    let x = Math.max(0, Math.floor(from) - 8);
    x < Math.min(width, from + textWidth + 8);
    x += slice
  ) {
    const along = Math.min(1, Math.max(0, (x - from) / textWidth));
    const y = bend / 2 - getRise(style, along, bend);
    context.drawImage(sheet, x, 0, slice, height, left + x, top + y, slice, height);
  }
}
