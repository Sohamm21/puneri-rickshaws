import { clamp, easeBetween } from '../../../shared/math.js';
import { CAPTIONS } from '../captions/index.js';
import { getPose, hasSetOff, LEAVING } from './captionMoves.js';

const [WIDTH, HEIGHT] = [1080, 1920];
const FONT = 'Teko';
const COLOURS = { plain: '#ffffff', strong: '#ffc52e' };
// In pixels of the full picture: in the sky, below what Instagram writes over the upper edge.
const PLACE = { x: 520, y: 420, widest: 760 };
// How far the letters lean, and how much of its size a line is high: Teko has much air above and below its capitals.
const [LEAN, LINE] = [0.14, 0.74];
// Marathi has signs above and below its letters, and needs more room.
const MARATHI = { letters: /\p{Script=Devanagari}/u, line: 0.96 };
// Splits a text where a reader would: Marathi signs stay with their letter.
const segmenter = new Intl.Segmenter('mr', { granularity: 'grapheme' });
// Capitals sit above the middle of the line of the font.
const CAPITALS = 0.07;
// A title grows slowly while it stands, so that it never rests.
const GROWTH = 0.035;
// The pictures within one, of which the blur of a fast move is made.
const BLUR = { samples: 7, shutter: 1 / 45 };
// What a hard landing does to the picture: seconds, and how much closer it jumps.
const HIT = { seconds: 0.2, punch: 0.035 };
const HARD = ['slam', 'blast', 'sink'];
const SPARKS = { count: 26, seconds: 0.42 };

const layer = new OffscreenCanvas(WIDTH, HEIGHT);
const pen = layer.getContext('2d');

// Loads the font of the captions. `address` is that of its file.
export async function loadCaptionFont(address) {
  const font = new FontFace(FONT, `url(${address})`, { weight: '300 700' });
  document.fonts.add(await font.load());
}

// The lines of a phrase as { line, letters, whole, size, high, y }, with the place of each letter from the middle of its line.
function layOut({ lines, y = PLACE.y }) {
  const rows = lines.map((line) => {
    const text = line.words.toUpperCase();
    pen.font = `700 ${line.size}px ${FONT}`;
    const width = pen.measureText(text).width;
    const size = line.size * Math.min(1, PLACE.widest / width);
    pen.font = `700 ${size}px ${FONT}`;
    const whole = pen.measureText(text).width;
    // Measured with all that stands before, which keeps the kerning of the font.
    const letters = [...segmenter.segment(text)].map(({ segment: letter, index }) => {
      const own = pen.measureText(letter).width;
      const end = pen.measureText(text.slice(0, index + letter.length)).width;
      return { letter, x: end - own / 2 - whole / 2 };
    });
    const high = size * (MARATHI.letters.test(text) ? MARATHI.line : LINE);
    return { line, letters, whole, size, high };
  });
  const height = rows.reduce((sum, { high }) => sum + high, 0);
  let top = y - height / 2;
  for (const row of rows) {
    row.y = top + row.high / 2;
    top += row.high;
  }
  return rows;
}

// Draws the letters of a row as they stand at one moment, as thick as `share`.
function drawRow({ line, letters, whole, size, y }, leave, moment, share) {
  const { time } = moment;
  pen.font = `700 ${size}px ${FONT}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = line.isStrong ? COLOURS.strong : COLOURS.plain;
  const growth = 1 + GROWTH * Math.max(0, time);
  for (const [i, { letter, x }] of letters.entries()) {
    const pose = getPose({ move: line.move, leave }, moment, i, letters.length);
    if (pose.alpha <= 0 || (x + whole / 2) / whole > pose.seen) continue;
    const scale = pose.scale * growth;
    const along = x * (1 + (pose.spread * letters.length) / whole);
    pen.save();
    pen.globalAlpha = pose.alpha * share;
    pen.filter = pose.blur > 0.5 ? `blur(${pose.blur}px)` : 'none';
    pen.translate(PLACE.x + pose.x + along * scale, y + pose.y);
    pen.rotate(pose.angle);
    pen.transform(scale, 0, -LEAN * scale, scale, 0, 0);
    pen.fillText(letter, 0, size * CAPITALS);
    pen.restore();
  }
}

// Puts what was drawn on the layer over the picture. In a cut the upper half goes one way and the lower one the other.
function putLayer(context, cut, y) {
  context.save();
  context.shadowColor = 'rgba(8, 5, 10, 0.75)';
  context.shadowBlur = 30;
  context.shadowOffsetY = 8;
  if (cut <= 0) context.drawImage(layer, 0, 0);
  else
    for (const side of [-1, 1]) {
      context.save();
      context.beginPath();
      const [far, slope] = [side * HEIGHT, 70];
      context.moveTo(-WIDTH, y + slope * 2);
      context.lineTo(WIDTH * 2, y - slope * 2);
      context.lineTo(WIDTH * 2, y + far);
      context.lineTo(-WIDTH, y + far);
      context.clip();
      context.drawImage(layer, side * 240 * cut * cut, side * 34 * cut);
      context.restore();
    }
  context.restore();
}

// Darkens the street softly behind a phrase, as much as `share`.
function paintShade(context, y, share) {
  const shade = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, `rgba(8, 5, 12, ${0.5 * share})`);
  shade.addColorStop(0.55, `rgba(8, 5, 12, ${0.3 * share})`);
  shade.addColorStop(1, 'rgba(8, 5, 12, 0)');
  context.save();
  context.translate(PLACE.x, y);
  context.scale(640, 270);
  context.fillStyle = shade;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

// A number from 0 to 1 that is always the same for `seed`.
function scatter(seed) {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

// Sparks that fly out from under a line which has just landed.
function paintSparks(context, { whole, size, y }, time) {
  const age = time / SPARKS.seconds;
  if (age < 0 || age >= 1) return;
  context.save();
  context.globalCompositeOperation = 'lighter';
  context.lineCap = 'round';
  for (let i = 0; i < SPARKS.count; i++) {
    const place = scatter(i + 1) * 2 - 1;
    const speed = 500 + 1100 * scatter(i + 41);
    const angle = place * 1.1 + (scatter(i + 83) - 0.5) * 0.5;
    const getPoint = (seconds) => {
      const far = (speed * (1 - Math.exp(-5 * seconds))) / 5;
      return [
        PLACE.x + (place * whole) / 2 + Math.sin(angle) * far * 1.6,
        y + size * 0.27 - Math.cos(angle) * far * 0.7 + 900 * seconds * seconds
      ];
    };
    context.strokeStyle = `rgba(255, ${170 + 60 * scatter(i + 7)}, 90, ${(1 - age) ** 1.5})`;
    context.lineWidth = 2 + 4 * scatter(i + 19) * (1 - age);
    context.beginPath();
    context.moveTo(...getPoint(Math.max(0, time - 0.035)));
    context.lineTo(...getPoint(time));
    context.stroke();
  }
  context.restore();
}

// Lets the picture jump closer and flash for a moment after a hard landing.
function paintHit(context, y, time) {
  if (time < 0 || time >= HIT.seconds) return;
  const force = (1 - time / HIT.seconds) ** 2;
  const scale = 1 + HIT.punch * force;
  context.save();
  context.translate(PLACE.x, y);
  context.scale(scale, scale);
  context.drawImage(context.canvas, -PLACE.x, -y);
  context.restore();
  context.fillStyle = `rgba(255, 238, 205, ${0.2 * force})`;
  context.fillRect(0, 0, WIDTH, HEIGHT);
}

// Draws one phrase, which is gone at the second `end` of the shot.
function paintPhrase(context, phrase, time, end) {
  const { leave } = phrase;
  const rows = layOut(phrase).filter(({ line }) => hasSetOff(time - line.at));
  if (rows.length === 0 || time >= end) return;
  const isLeaving = leave !== 'none' && end - time < LEAVING;
  const share =
    easeBetween(-0.14, 0.1, time - phrase.lines[0].at) *
    (isLeaving ? (end - time) / LEAVING : 1);
  const y = phrase.y ?? PLACE.y;
  const hard = rows.filter(({ line }) => HARD.includes(line.move));
  for (const row of hard) paintHit(context, row.y, time - row.line.at);
  paintShade(context, y, share);

  pen.clearRect(0, 0, WIDTH, HEIGHT);
  pen.globalCompositeOperation = 'lighter';
  for (let i = 0; i < BLUR.samples; i++) {
    const now = time + (i / BLUR.samples - 0.5) * BLUR.shutter;
    for (const row of rows)
      drawRow(
        row,
        leave,
        { time: now - row.line.at, left: leave === 'none' ? Infinity : end - now },
        1 / BLUR.samples
      );
  }
  const cut = leave === 'cut' ? clamp(1 - (end - time) / LEAVING, 0, 1) : 0;
  putLayer(context, cut, y);
  for (const row of hard) paintSparks(context, row, time - row.line.at);
}

// Writes `phrases` in the format of captions/index.js over a picture, at a second of a shot that lasts `length` seconds.
export function paintPhrases(context, phrases, time, length) {
  for (const phrase of phrases)
    paintPhrase(context, phrase, time, phrase.until ?? length);
}

// The same for the titles of the shot `name` in a language of CAPTIONS.
export function paintCaption(context, { language, name, time, length }) {
  paintPhrases(context, CAPTIONS[language][name] ?? [], time, length);
}
