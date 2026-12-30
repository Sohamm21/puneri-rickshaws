import { createRandom } from '../../shared/random.js';

// The gold border of a Paithani, as it is woven: stepped shapes, thread by thread. All sizes are in metres, for
// paintRegion of sheet.js.

const GOLD = '#c9973a';
const GOLD_LIGHT = '#f0d28c';
const GOLD_DARK = '#7d4f16';
export const MAGENTA = '#8c1148';
export const PEACOCK = '#0a5a52';

const range = (count) => Array.from({ length: count }, (_, i) => i);

// A diamond with stepped edges, as threads that cross each other give it.
function weaveLozenge(context, x, y, halfWidth, halfHeight, colour, steps = 5) {
  context.fillStyle = colour;
  for (const i of range(steps)) {
    const share = (i + 1) / steps;
    const high = halfHeight * (1 - i / steps);
    context.fillRect(x - halfWidth * share, y - high, halfWidth * share * 2, high * 2);
  }
}

// A leaf of the creeper, stepped as well.
function weaveSprig(context, x, y, size, isDown) {
  const turn = isDown ? -1 : 1;
  context.fillStyle = PEACOCK;
  context.fillRect(x - size * 0.05, y - (size * turn) / 2, size * 0.1, size * turn);
  for (const side of [-1, 1]) {
    weaveLozenge(
      context,
      x + side * size * 0.3,
      y + turn * size * 0.12,
      size * 0.2,
      size * 0.3,
      PEACOCK,
      3
    );
  }
  weaveLozenge(context, x, y + turn * size * 0.42, size * 0.19, size * 0.26, MAGENTA, 3);
}

// Fine lines of thread over all of it, not all equally bright.
function weaveThreads(context, left, bottom, width, height, seed) {
  const random = createRandom(seed);
  const gap = 0.0042;
  for (let y = bottom; y < bottom + height; y += gap) {
    context.fillStyle =
      random() < 0.5 ? 'rgba(60, 28, 4, 0.16)' : 'rgba(255, 236, 180, 0.13)';
    context.fillRect(left, y, width, gap * 0.45);
  }
}

// A border from `left` to `right`, `height` wide from `bottom` up, with pointed teeth towards the cloth. `isClosed` finishes
// both ends.
export function weaveBorder(
  context,
  { left, right, bottom, height, seed = 1, isClosed = false }
) {
  const width = right - left;
  const teeth = height * 0.2;
  const band = height - teeth;
  const y = (share) => bottom + band * share;
  context.fillStyle = GOLD;
  context.fillRect(left, bottom, width, band);
  // Two dark lines with a light one between them, at both edges.
  for (const [share, size, colour] of [
    [0, 0.05, GOLD_DARK],
    [0.1, 0.04, GOLD_LIGHT],
    [0.17, 0.035, GOLD_DARK],
    [0.795, 0.035, GOLD_DARK],
    [0.86, 0.04, GOLD_LIGHT],
    [0.95, 0.05, GOLD_DARK]
  ]) {
    context.fillStyle = colour;
    context.fillRect(left, y(share), width, band * size);
  }
  const step = width / Math.max(1, Math.round(width / (band * 0.92)));
  for (const i of range(Math.round(width / step))) {
    const x = left + (i + 0.5) * step;
    const middle = y(0.5);
    weaveLozenge(context, x, middle, step * 0.37, band * 0.27, GOLD_DARK, 6);
    weaveLozenge(
      context,
      x,
      middle,
      step * 0.31,
      band * 0.225,
      i % 2 ? PEACOCK : MAGENTA,
      6
    );
    weaveLozenge(context, x, middle, step * 0.17, band * 0.12, GOLD_LIGHT, 4);
    weaveLozenge(context, x, middle, step * 0.07, band * 0.05, GOLD_DARK, 2);
    if (i > 0) weaveSprig(context, x - step / 2, middle, band * 0.42, i % 2 === 0);
  }
  const toothWidth = step / 3;
  for (const i of range(Math.round(width / toothWidth))) {
    const x = left + (i + 0.5) * toothWidth;
    weaveLozenge(context, x, y(1), toothWidth * 0.42, teeth, GOLD, 4);
  }
  if (isClosed) {
    context.fillStyle = GOLD_DARK;
    for (const x of [left, right - band * 0.06])
      context.fillRect(x, bottom, band * 0.06, band);
  }
  weaveThreads(context, left, bottom, width, band, seed);
}

// The same border standing up, `left` metres from the left, with its teeth to the right.
export function weaveUprightBorder(context, { left, bottom, top, width, seed }) {
  context.save();
  context.translate(left, top);
  context.rotate(-Math.PI / 2);
  weaveBorder(context, { left: 0, right: top - bottom, bottom: 0, height: width, seed });
  context.restore();
}

// Small gold figures spread over the cloth, in rows that are shifted against each other.
export function weaveButtis(context, { left, right, bottom, top, gap, size }) {
  const rows = Math.round((top - bottom) / gap);
  for (const row of range(rows)) {
    const y = bottom + (row + 0.5) * gap;
    for (let x = left + (row % 2 ? 0.5 : 0) * gap + gap / 4; x < right; x += gap) {
      weaveLozenge(context, x, y, size * 0.34, size * 0.5, GOLD, 4);
      weaveLozenge(context, x, y, size * 0.13, size * 0.2, MAGENTA, 2);
      for (const side of [-1, 1])
        weaveLozenge(
          context,
          x + side * size * 0.42,
          y - size * 0.3,
          size * 0.14,
          size * 0.18,
          GOLD_LIGHT,
          2
        );
    }
  }
}
