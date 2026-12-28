import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';

const SEED = 77;
const TILE = 256;
const COLUMNS = 4;
const MIDDLE = TILE / 2;
// Keeps neighbours from showing at the edge of a tile when it is far away.
const MARGIN = 0.03;
const LEAF_COLOURS = ['#86662f', '#977238', '#6f5128', '#75703a', '#a37e40', '#5c4326'];
const PETAL_COLOURS = ['#d9851c', '#e0a21f', '#b8402a', '#c95a78', '#d98f1c'];

// A closed shape with ragged edges around the middle of the tile.
function traceScrap(context, halfWidth, halfHeight, raggedness, random) {
  const corners = 26;
  context.beginPath();
  for (let i = 0; i < corners; i++) {
    const angle = (i / corners) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const square = 1 / Math.max(Math.abs(cos), Math.abs(sin));
    const reach = square * (1 - random() * raggedness);
    context.lineTo(MIDDLE + cos * reach * halfWidth, MIDDLE + sin * reach * halfHeight);
  }
  context.closePath();
}

// Light and dark folds over whatever has been drawn, without going past its edges.
function drawFolds(context, count, strength, random) {
  context.save();
  context.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < count; i++) {
    const x = random() * TILE;
    const y = random() * TILE;
    const angle = random() * Math.PI * 2;
    const reach = 40 + random() * 110;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    context.lineTo(
      x + Math.cos(angle + 0.35) * reach,
      y + Math.sin(angle + 0.35) * reach
    );
    const shade = random() < 0.55 ? '30,24,18' : '255,252,240';
    context.fillStyle = `rgba(${shade},${strength * (0.4 + random() * 0.6)})`;
    context.fill();
  }
  context.restore();
}

// Paper with grey lines of print that nobody can read.
function drawNewspaper(context, random) {
  traceScrap(context, 112, 88, 0.09, random);
  context.fillStyle = '#b5ad98';
  context.fill();
  context.save();
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = 'rgba(40,38,36,0.55)';
  context.fillRect(30, 52, 120, 12);
  for (let column = 0; column < 4; column++) {
    for (let line = 0; line < 13; line++) {
      if (column > 1 && line > 2 && line < 8) continue;
      context.fillRect(26 + column * 52, 74 + line * 9, 34 + random() * 12, 3);
    }
  }
  context.fillStyle = 'rgba(70,66,62,0.6)';
  context.fillRect(132, 98, 92, 42);
  context.restore();
  drawFolds(context, 12, 0.3, random);
}

function drawPaper(context, random) {
  traceScrap(context, 92, 104, 0.22, random);
  context.fillStyle = '#bdb8aa';
  context.fill();
  drawFolds(context, 16, 0.26, random);
}

// A thin carrier bag, trodden flat.
function drawBag(context, random) {
  traceScrap(context, 88, 100, 0.34, random);
  context.fillStyle = '#a9b1b3';
  context.fill();
  drawFolds(context, 34, 0.34, random);
}

// An empty packet with torn ends, in plain colours of no brand.
function drawWrapper(context, main, band, random) {
  traceScrap(context, 58, 104, 0.13, random);
  context.fillStyle = main;
  context.fill();
  context.save();
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = band;
  context.fillRect(0, 96, TILE, 46);
  context.fillStyle = '#a8a9a6';
  context.fillRect(0, 0, TILE, 42);
  context.fillRect(0, TILE - 40, TILE, 40);
  context.restore();
  drawFolds(context, 14, 0.36, random);
}

function drawCardboard(context, random) {
  traceScrap(context, 108, 76, 0.12, random);
  context.fillStyle = '#8b6c48';
  context.fill();
  context.save();
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = 'rgba(50,34,18,0.28)';
  for (let x = 0; x < TILE; x += 12) context.fillRect(x, 0, 3, TILE);
  context.restore();
  drawFolds(context, 7, 0.25, random);
}

// Dry leaves lying next to each other, each with a stalk and a darker half.
function drawLeaves(context, count, random) {
  for (let i = 0; i < count; i++) {
    const length = 11 + random() * 9;
    const width = length * (0.36 + random() * 0.2);
    context.save();
    context.translate(38 + random() * 180, 38 + random() * 180);
    context.rotate(random() * Math.PI * 2);
    context.fillStyle = LEAF_COLOURS[Math.floor(random() * LEAF_COLOURS.length)];
    context.beginPath();
    context.moveTo(-length, 0);
    context.quadraticCurveTo(0, -width * 1.5, length, 0);
    context.quadraticCurveTo(0, width * 1.5, -length, 0);
    context.fill();
    context.fillStyle = 'rgba(30,18,8,0.28)';
    context.beginPath();
    context.moveTo(-length, 0);
    context.quadraticCurveTo(0, width * 1.5, length, 0);
    context.fill();
    context.fillRect(-length - 6, -1, 8, 2);
    context.restore();
  }
}

function drawPetals(context, random) {
  for (let i = 0; i < 26; i++) {
    context.save();
    context.translate(30 + random() * 196, 30 + random() * 196);
    context.rotate(random() * Math.PI * 2);
    context.fillStyle = PETAL_COLOURS[Math.floor(random() * PETAL_COLOURS.length)];
    context.beginPath();
    context.ellipse(0, 0, 11 + random() * 6, 6 + random() * 4, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

// Cigarette ends and burnt matches.
function drawButts(context, random) {
  for (let i = 0; i < 7; i++) {
    context.save();
    context.translate(44 + random() * 168, 44 + random() * 168);
    context.rotate(random() * Math.PI * 2);
    context.fillStyle = '#b9b2a2';
    context.fillRect(-20, -6, 28, 12);
    context.fillStyle = '#a5662c';
    context.fillRect(4, -6, 20, 12);
    context.fillStyle = '#2b2725';
    context.fillRect(-25, -6, 6, 12);
    context.restore();
  }
}

// The side of a paper cup, with a plain band and a drip of tea.
function drawCup(context) {
  context.fillStyle = '#c2bba9';
  context.fillRect(0, 0, TILE, TILE);
  context.fillStyle = '#8f4a2c';
  context.fillRect(0, 104, TILE, 58);
  context.fillStyle = 'rgba(90,52,24,0.55)';
  context.fillRect(60, 0, 12, 120);
  context.fillRect(180, 0, 8, 80);
}

// A clear water bottle, as light and dark stripes, with a plain blue label and cap.
function drawBottle(context) {
  context.fillStyle = '#8fa0a6';
  context.fillRect(0, 0, TILE, TILE);
  for (let x = 0; x < TILE; x += 32) {
    context.fillStyle = 'rgba(220,232,235,0.55)';
    context.fillRect(x, 0, 9, TILE);
    context.fillStyle = 'rgba(60,76,82,0.4)';
    context.fillRect(x + 16, 0, 7, TILE);
  }
  context.fillStyle = '#4c7494';
  context.fillRect(0, 96, TILE, 62);
  context.fillStyle = '#2f5f94';
  context.fillRect(0, 0, TILE, 26);
}

// The green and brown husk of a coconut, and its white inside at the top of the tile.
function drawCoconut(context, random) {
  context.fillStyle = '#6a6a35';
  context.fillRect(0, 0, TILE, TILE);
  for (let i = 0; i < 60; i++) {
    context.fillStyle = random() < 0.6 ? 'rgba(92,64,34,0.45)' : 'rgba(118,128,62,0.4)';
    context.fillRect(random() * TILE, 60 + random() * 196, 8 + random() * 26, 26);
  }
  context.fillStyle = '#c9c0a4';
  context.fillRect(0, 0, TILE, 52);
}

// A splash of gutka that has run down and dried.
function drawStain(context, drips, random) {
  const blot = (x, y, radius) => {
    context.beginPath();
    context.ellipse(x, y, radius, radius * (0.7 + random() * 0.5), 0, 0, Math.PI * 2);
    context.fill();
  };
  context.fillStyle = '#5a1d12';
  for (let i = 0; i < 22; i++) {
    const reach = random() ** 1.6 * 92;
    const angle = random() * Math.PI * 2;
    blot(
      MIDDLE + Math.cos(angle) * reach,
      86 + Math.sin(angle) * reach * 0.6,
      lerp(24, 4, reach / 92)
    );
  }
  context.fillStyle = '#67241a';
  for (let i = 0; i < drips; i++) {
    const x = MIDDLE + (random() - 0.5) * 100;
    const length = 40 + random() * 100;
    context.fillRect(x, 86, 4 + random() * 5, length);
    blot(x + 3, 86 + length, 6);
  }
}

// What is on each tile, with the colour of its edges.
const PICTURES = {
  newspaper: { edge: '181,173,152', draw: drawNewspaper },
  paper: { edge: '189,184,170', draw: drawPaper },
  bag: { edge: '169,177,179', draw: drawBag },
  cardboard: { edge: '139,108,72', draw: drawCardboard },
  wrapperRed: {
    edge: '130,45,36',
    draw: (context, random) => drawWrapper(context, '#8e2f26', '#c08a2c', random)
  },
  wrapperGreen: {
    edge: '50,98,62',
    draw: (context, random) => drawWrapper(context, '#32623e', '#b9b48c', random)
  },
  wrapperBlue: {
    edge: '56,76,128',
    draw: (context, random) => drawWrapper(context, '#384c80', '#b8b6ae', random)
  },
  leaves: {
    edge: '110,82,42',
    draw: (context, random) => drawLeaves(context, 26, random)
  },
  fewLeaves: {
    edge: '110,82,42',
    draw: (context, random) => drawLeaves(context, 11, random)
  },
  petals: { edge: '200,120,40', draw: drawPetals },
  butts: { edge: '165,140,110', draw: drawButts },
  cup: { edge: '194,187,169', draw: drawCup },
  bottle: { edge: '143,160,166', draw: drawBottle },
  coconut: { edge: '106,106,53', draw: drawCoconut },
  stain: { edge: '90,29,18', draw: (context, random) => drawStain(context, 5, random) },
  splash: { edge: '90,29,18', draw: (context, random) => drawStain(context, 1, random) }
};
const NAMES = Object.keys(PICTURES);

// All the pictures of litter side by side in one texture.
export function createLitterTexture() {
  const rows = Math.ceil(NAMES.length / COLUMNS);
  const texture = createCanvasTexture(COLUMNS * TILE, rows * TILE, (context) => {
    NAMES.forEach((name, i) => {
      const { edge, draw } = PICTURES[name];
      // Drawn on its own first, so that folds stay within the shape.
      const tile = document.createElement('canvas');
      tile.width = TILE;
      tile.height = TILE;
      draw(tile.getContext('2d'), createRandom(SEED + i));
      const x = (i % COLUMNS) * TILE;
      const y = Math.floor(i / COLUMNS) * TILE;
      // Nearly clear, but it stops edges from turning black far away.
      context.fillStyle = `rgba(${edge},0.03)`;
      context.fillRect(x, y, TILE, TILE);
      context.drawImage(tile, x, y);
    });
  });
  texture.anisotropy = 8;
  return texture;
}

// Turns a place on a picture, from 0 to 1 across and up, into one on the whole texture.
export function findOnPicture(name, across, up) {
  const cell = NAMES.indexOf(name);
  const rows = Math.ceil(NAMES.length / COLUMNS);
  const column = cell % COLUMNS;
  const row = Math.floor(cell / COLUMNS);
  return [
    (column + lerp(MARGIN, 1 - MARGIN, across)) / COLUMNS,
    1 - (row + 1 - lerp(MARGIN, 1 - MARGIN, up)) / rows
  ];
}
