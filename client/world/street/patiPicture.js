import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { FONT } from './signAtlas.js';

const SEED = 412;
const WIDTH = 1024;
export const WALL_COLOUR = '#c9bfa0';
const PAINT = '#b3261e';
const WORD_GAP = 28;
// Each word with its size and how thickly it is painted. `tail` is how far along the line the
// swoop of the brush starts, from 0 to 1.
const LINES = [
  {
    y: 132,
    words: [
      { text: 'येथे', size: 96, brush: 2 },
      { text: 'कचरा', size: 114, brush: 9 },
      { text: 'टाकणाऱ्या', size: 96, brush: 2 }
    ]
  },
  {
    y: 258,
    words: [
      { text: 'नवऱ्याची', size: 96, brush: 2 },
      { text: 'बायको', size: 96, brush: 2 }
    ],
    tail: 0.9
  },
  {
    y: 384,
    words: [
      { text: 'पळून', size: 96, brush: 2 },
      { text: 'जाईल.', size: 96, brush: 2 }
    ],
    tail: 0.78
  }
];

// The swoop of a brush below a word: thin where it starts, and round and thick at its end.
function drawTail(context, x, y, size) {
  context.beginPath();
  context.moveTo(x, y);
  context.bezierCurveTo(
    x + size * 0.12,
    y + size * 0.5,
    x + size * 0.6,
    y + size * 0.75,
    x + size,
    y + size * 0.18
  );
  context.bezierCurveTo(
    x + size * 1.08,
    y + size * 0.6,
    x + size * 0.25,
    y + size * 0.98,
    x,
    y
  );
  context.fill();
}

// One line of the text in the middle of the wall. Each word is drawn whole, because the letters
// of Marathi join.
function drawLine(context, { y, words, tail }, random) {
  const setFont = ({ size }) => {
    context.font = `bold ${size}px ${FONT}`;
  };
  const widths = words.map((word) => {
    setFont(word);
    return context.measureText(word.text).width;
  });
  const total = widths.reduce((sum, width) => sum + width, WORD_GAP * (words.length - 1));
  const start = (WIDTH - total) / 2;
  let x = start;
  words.forEach((word, i) => {
    setFont(word);
    context.save();
    // No hand paints perfectly level.
    context.translate(x, y + (random() - 0.5) * 7);
    context.rotate((random() - 0.4) * 0.018);
    context.lineWidth = word.brush;
    context.fillText(word.text, 0, 0);
    context.strokeText(word.text, 0, 0);
    context.restore();
    x += widths[i] + WORD_GAP;
  });
  if (tail) drawTail(context, start + total * tail, y + 2, 104);
}

// Mud that has splashed up from the ground, and streaks that rain left below the ledge.
function drawDirt(context, height, random) {
  const mudTop = height * 0.78;
  const mud = context.createLinearGradient(0, mudTop, 0, height);
  mud.addColorStop(0, 'rgba(84,66,44,0)');
  mud.addColorStop(1, 'rgba(72,56,38,0.75)');
  context.fillStyle = mud;
  context.fillRect(0, mudTop, WIDTH, height - mudTop);
  for (let i = 0; i < 60; i++) {
    context.fillStyle = `rgba(66,54,38,${0.12 + random() * 0.2})`;
    context.beginPath();
    context.ellipse(
      random() * WIDTH,
      height,
      20 + random() * 90,
      6 + random() ** 2 * 40,
      0,
      0,
      Math.PI * 2
    );
    context.fill();
  }
  for (let i = 0; i < 26; i++) {
    context.fillStyle = `rgba(88,76,56,${0.04 + random() * 0.08})`;
    context.fillRect(random() * WIDTH, 0, 3 + random() * 12, 40 + random() * 190);
  }
}

// A Puneri pati, painted by hand on a cream wall. `aspect` is the wall's width over its height.
export function createPatiTexture(aspect) {
  const height = Math.round(WIDTH / aspect);
  const texture = createCanvasTexture(WIDTH, height, (context) => {
    const random = createRandom(SEED);
    context.fillStyle = WALL_COLOUR;
    context.fillRect(0, 0, WIDTH, height);
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.lineJoin = 'round';
    context.fillStyle = PAINT;
    context.strokeStyle = PAINT;
    for (const line of LINES) drawLine(context, line, random);
    drawDirt(context, height, random);
  });
  texture.anisotropy = 8;
  return texture;
}
