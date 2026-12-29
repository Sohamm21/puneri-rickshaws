import { SPEED_BREAKERS } from '../../../shared/config.js';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';

const SEED = 906;
const WIDTH = 1024;
const ROW_HEIGHT = 256;
// Keeps neighbouring rows from bleeding into each other when seen from far away.
const ROW_MARGIN = 6;
const PIXELS_PER_METRE = WIDTH / (2 * SPEED_BREAKERS.halfWidth);
const TAR = '#41403e';
const COLOURS = { yellow: '#dba91f', white: '#d0ccbf', band: '#d0ccbf' };
const STRIPE = 0.5 * PIXELS_PER_METRE;
const CHIPPED_SPOTS = 2600;
const FLAKES_PER_SPOT = 16;
const TYRE_MARKS = 260;
// Where wheels roll, in metres from the middle. Hardly any paint survives there.
const WHEEL_TRACKS = [-2.85, -1.35, 1.35, 2.85];
const TRACK_WIDTH = 0.35;
// One row of the picture for each way of painting them.
const ROWS = ['none', 'yellow', 'white', 'band'];

// Slanted stripes, straight blocks, or one band all along.
function drawStripes(context, paint) {
  context.fillStyle = COLOURS[paint];
  if (paint === 'band') {
    context.fillRect(0, ROW_HEIGHT * 0.12, WIDTH, ROW_HEIGHT * 0.76);
    return;
  }
  const slant = paint === 'yellow' ? STRIPE : 0;
  for (let x = -STRIPE * 2; x < WIDTH; x += STRIPE * 2) {
    context.beginPath();
    context.moveTo(x, ROW_HEIGHT);
    context.lineTo(x + STRIPE, ROW_HEIGHT);
    context.lineTo(x + STRIPE + slant, 0);
    context.lineTo(x + slant, 0);
    context.fill();
  }
}

// How likely the paint is to have come off at one spot across the road.
function getWear(x) {
  const offset = x / PIXELS_PER_METRE - SPEED_BREAKERS.halfWidth;
  const track = Math.max(
    ...WHEEL_TRACKS.map((middle) => Math.exp(-(((offset - middle) / TRACK_WIDTH) ** 2)))
  );
  return 0.2 + 0.65 * track;
}

// Bare tar where the paint has come off, in ragged groups of small flakes.
function drawChips(context, random) {
  context.fillStyle = TAR;
  for (let i = 0; i < CHIPPED_SPOTS; i++) {
    const x = random() * WIDTH;
    const y = random() * ROW_HEIGHT;
    if (random() > getWear(x)) continue;
    const spread = 4 + random() ** 3 * 26;
    for (let j = 0; j < FLAKES_PER_SPOT; j++) {
      context.globalAlpha = 0.35 + random() * 0.65;
      const flakeX = x + (random() - 0.5) * (random() + 0.4) * spread;
      const flakeY = y + (random() - 0.5) * (random() + 0.4) * spread * 1.6;
      context.fillRect(flakeX, flakeY, 1 + random() * 3.5, 1 + random() * 6);
    }
  }
  context.globalAlpha = 1;
}

// Rubber and dirt that wheels have dragged over the paint, thickest in their tracks.
function drawTyreMarks(context, random) {
  for (let i = 0; i < TYRE_MARKS; i++) {
    const x = random() * WIDTH;
    if (random() > getWear(x)) continue;
    context.fillStyle = `rgba(48,46,43,${0.05 + random() * 0.17})`;
    context.fillRect(x, 0, 2 + random() * 9, ROW_HEIGHT);
  }
}

// Dust that gathers against both feet, and at the ends where nobody drives.
function drawDust(context) {
  const fade = (x, y, toX, toY, strength) => {
    const gradient = context.createLinearGradient(x, y, toX, toY);
    gradient.addColorStop(0, `rgba(112,101,84,${strength})`);
    gradient.addColorStop(1, 'rgba(112,101,84,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, ROW_HEIGHT);
  };
  fade(0, 0, 0, ROW_HEIGHT * 0.2, 0.5);
  fade(0, ROW_HEIGHT, 0, ROW_HEIGHT * 0.8, 0.5);
  fade(0, 0, WIDTH * 0.18, 0, 0.85);
  fade(WIDTH, 0, WIDTH * 0.82, 0, 0.85);
}

// Worn tar with what is left of the paint. All the breakers share this one picture.
export function createBreakerTexture() {
  const random = createRandom(SEED);
  const texture = createCanvasTexture(WIDTH, ROW_HEIGHT * ROWS.length, (context) => {
    ROWS.forEach((paint, row) => {
      context.save();
      context.translate(0, row * ROW_HEIGHT);
      context.beginPath();
      context.rect(0, 0, WIDTH, ROW_HEIGHT);
      context.clip();
      context.fillStyle = TAR;
      context.fillRect(0, 0, WIDTH, ROW_HEIGHT);
      if (paint !== 'none') {
        drawStripes(context, paint);
        drawChips(context, random);
        drawTyreMarks(context, random);
      }
      drawDust(context);
      context.restore();
    });
  });
  texture.anisotropy = 8;
  return texture;
}

// Where a point is in that picture. `acrossShare` and `alongShare` go from 0 to 1 over one bump.
export function getPaintSpot(paint, acrossShare, alongShare) {
  const row = ROWS.indexOf(paint ?? 'none');
  const y = row * ROW_HEIGHT + ROW_MARGIN + alongShare * (ROW_HEIGHT - 2 * ROW_MARGIN);
  return [acrossShare, 1 - y / (ROW_HEIGHT * ROWS.length)];
}
