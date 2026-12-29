import { drawText } from './signAtlas.js';
import {
  drawFolds,
  drawLines,
  drawSpeckled,
  fillAll,
  fillArea,
  fillOval,
  pick
} from './stallPainting.js';

const RED = '#a81f16';
const YELLOW = '#f4c62c';
const CREAM = '#f5ead0';
const TURQUOISE = '#2f8f86';
const LEAF = '#2f7d2c';

// Where the pictures of a paan stall are in stallPictures.js, as there.
const SACHET_STRIPS = 6;
const strips = Object.fromEntries(
  Array.from({ length: SACHET_STRIPS }, (_, i) => [
    `sachets${i}`,
    [512 + i * 42, 1024, 42, 320]
  ])
);
const JAR_NAMES = ['supariJar', 'sweetJar', 'gulkandJar', 'fennelJar'];
const jars = Object.fromEntries(
  JAR_NAMES.map((name, i) => [name, [768 + i * 64, 1408, 64, 128]])
);
export const PAAN_PICTURES = {
  paanSign: [0, 1024, 512, 128],
  paanFront: [0, 1152, 512, 232],
  betelLeaf: [0, 1384, 128, 128],
  wetCloth: [128, 1384, 192, 128],
  paanShort: [320, 1384, 192, 106],
  rustyTin: [512, 1344, 128, 192],
  paintedBoards: [640, 1344, 128, 192],
  paanSide: [768, 1024, 256, 384],
  ...strips,
  ...jars
};
export const SACHET_NAMES = Object.keys(strips);
export { JAR_NAMES };

// The outline of a betel leaf that points down, `size` pixels from its middle to its tip.
function traceLeaf(context, x, y, size) {
  context.beginPath();
  context.moveTo(x, y - size * 0.62);
  context.bezierCurveTo(
    x + size * 0.35,
    y - size * 1.05,
    x + size * 1.0,
    y - size * 0.75,
    x + size * 0.86,
    y - size * 0.1
  );
  context.bezierCurveTo(
    x + size * 0.74,
    y + size * 0.42,
    x + size * 0.25,
    y + size * 0.6,
    x,
    y + size
  );
  context.bezierCurveTo(
    x - size * 0.25,
    y + size * 0.6,
    x - size * 0.74,
    y + size * 0.42,
    x - size * 0.86,
    y - size * 0.1
  );
  context.bezierCurveTo(
    x - size * 1.0,
    y - size * 0.75,
    x - size * 0.35,
    y - size * 1.05,
    x,
    y - size * 0.62
  );
}

// A betel leaf with its veins, all of which begin at the stalk.
function drawLeaf(context, x, y, size, { colour = LEAF, vein = '#a9c96a', edge } = {}) {
  traceLeaf(context, x, y, size);
  context.fillStyle = colour;
  context.fill();
  if (edge) {
    context.strokeStyle = edge;
    context.lineWidth = size * 0.09;
    context.stroke();
  }
  context.strokeStyle = vein;
  context.lineWidth = Math.max(1.2, size * 0.045);
  for (const reach of [-0.62, -0.34, 0, 0.34, 0.62]) {
    context.beginPath();
    context.moveTo(x, y - size * 0.62);
    context.quadraticCurveTo(
      x + reach * size * 1.1,
      y - size * 0.2,
      x + reach * size * 0.75,
      y + size * (0.88 - Math.abs(reach) * 0.95)
    );
    context.stroke();
  }
}

// Paint that has been in the sun and rain for years: scratches, and rust that runs down from the edges.
function drawAge(context, width, height, count, random) {
  for (let i = 0; i < count; i++) {
    const x = random() * width;
    const y = random() < 0.5 ? 0 : random() * height;
    const length = 8 + random() * height * 0.28;
    const run = context.createLinearGradient(0, y, 0, y + length);
    run.addColorStop(0, 'rgba(96,52,24,0.42)');
    run.addColorStop(1, 'rgba(96,52,24,0)');
    context.fillStyle = run;
    context.fillRect(x, y, 1 + random() * 3.5, length);
    context.fillStyle = 'rgba(245,235,210,0.2)';
    context.fillRect(random() * width, random() * height, 2 + random() * 9, 1.4);
  }
}

// Hand-painted letters with a dark shadow to one side, as sign painters do them.
function paintWords(context, text, { x, y, size, maxWidth, colour, shadow }) {
  const step = size * 0.055;
  drawText(context, text, { x: x + step, y: y + step, size, maxWidth, colour: shadow });
  drawText(context, text, { x, y, size, maxWidth, colour });
}

// The frame that is painted along the edges of a board.
function drawFrame(context, width, height, inset, thickness, colour) {
  context.strokeStyle = colour;
  context.lineWidth = thickness;
  context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
}

// Planks beside each other in faded paint.
function drawBoards(context, width, height, spacing, random) {
  fillAll(context, TURQUOISE, width, height);
  for (let x = 0; x < width; x += spacing) {
    context.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,30,30,0.1)';
    context.fillRect(x, 0, spacing, height);
  }
  drawLines(context, width, height, spacing, 2, 'rgba(8,34,34,0.6)', true);
}

// One strip of sachets of mouth freshener, with a crimped seam between every two. They are of no make: only
// colours, a leaf or a spot, and a bar where a name would be.
const WRAPPERS = [
  { paper: '#d9a91c', second: '#a3201a', spot: LEAF },
  { paper: '#1f7a3c', second: '#f0d048', spot: '#f3ead0' },
  { paper: '#c8286a', second: '#f6e3ea', spot: '#f2c230' },
  { paper: '#cfd4d8', second: '#2459a6', spot: '#2459a6' },
  { paper: '#5a2a8a', second: '#e8c23a', spot: '#e8c23a' },
  { paper: '#d9571c', second: '#fff0cc', spot: '#7a1c14' }
];
function drawSachets(context, width, height, number) {
  const { paper, second, spot } = WRAPPERS[number];
  const tall = height / 8;
  for (let y = 0; y < height; y += tall) {
    context.fillStyle = paper;
    context.fillRect(0, y, width, tall);
    context.fillStyle = second;
    context.fillRect(0, y + tall * 0.62, width, tall * 0.18);
    if (number % 2 === 0)
      drawLeaf(context, width / 2, y + tall * 0.34, 8, { colour: spot });
    else fillOval(context, spot, width / 2, y + tall * 0.36, 8, 7);
    // Foil that bulges: a bright stripe and a dark side.
    const foil = context.createLinearGradient(0, 0, width, 0);
    foil.addColorStop(0, 'rgba(0,0,0,0.25)');
    foil.addColorStop(0.28, 'rgba(255,255,255,0.45)');
    foil.addColorStop(0.45, 'rgba(255,255,255,0)');
    foil.addColorStop(1, 'rgba(0,0,0,0.3)');
    context.fillStyle = foil;
    context.fillRect(0, y, width, tall);
    context.fillStyle = 'rgba(245,245,240,0.75)';
    context.fillRect(0, y, width, 4);
    context.fillStyle = 'rgba(0,0,0,0.5)';
    context.fillRect(0, y + 4, width, 1.5);
  }
}

// What is in a jar, seen through its glass, which shines at the left.
const FILLINGS = {
  supariJar: ['#6a4022', '#9a6a3c', '#4a2a16'],
  sweetJar: ['#c8286a', '#e8c23a', '#3f9a5a', '#f1ece0'],
  gulkandJar: ['#6a1830', '#8a2440', '#50101f'],
  fennelJar: ['#7c9a3c', '#a9b45c', '#5f7a2c']
};
function drawJar(context, name, width, height, random) {
  fillAll(context, '#b9c6c4', width, height);
  const colours = FILLINGS[name];
  context.fillStyle = colours[0];
  context.fillRect(0, height * 0.24, width, height * 0.72);
  for (let i = 0; i < 150; i++)
    fillOval(
      context,
      pick(colours, random),
      random() * width,
      height * (0.26 + random() * 0.68),
      2.2 + random() * 1.6
    );
  // The picture goes once round the jar, so every side of it needs its own shine.
  for (let x = 6; x < width; x += 21) {
    context.fillStyle = 'rgba(255,255,255,0.5)';
    context.fillRect(x, height * 0.08, 2.5, height * 0.84);
    context.fillStyle = 'rgba(20,30,30,0.18)';
    context.fillRect(x + 10, 0, 5, height);
  }
}

const sachets = Object.fromEntries(
  SACHET_NAMES.map((name, i) => [
    name,
    (context, width, height) => drawSachets(context, width, height, i)
  ])
);
const jarDrawings = Object.fromEntries(
  JAR_NAMES.map((name) => [
    name,
    (context, width, height, random) => drawJar(context, name, width, height, random)
  ])
);

// How each picture is painted, by its name in PAAN_PICTURES.
export const PAAN_DRAWINGS = {
  ...sachets,
  ...jarDrawings,
  // The long board above the front.
  paanSign(context, width, height, random) {
    fillAll(context, RED, width, height);
    drawFrame(context, width, height, 7, 5, YELLOW);
    for (const x of [58, width - 58])
      drawLeaf(context, x, 58, 40, { colour: '#3c9434', edge: CREAM });
    const words = { x: width / 2, y: 68, size: 92, maxWidth: 300 };
    paintWords(context, 'पान शॉप', { ...words, colour: YELLOW, shadow: '#3a0a08' });
    drawAge(context, width, height, 26, random);
  },
  // The ends of that board.
  paanShort(context, width, height, random) {
    fillAll(context, RED, width, height);
    drawFrame(context, width, height, 6, 4, YELLOW);
    const words = { x: width / 2, y: 58, size: 70, maxWidth: 160 };
    paintWords(context, 'पान', { ...words, colour: YELLOW, shadow: '#3a0a08' });
    drawAge(context, width, height, 12, random);
  },
  // The outside of the walls, which drivers see first.
  paanSide(context, width, height, random) {
    drawBoards(context, width, height, 43, random);
    drawLeaf(context, width / 2, 92, 62, { edge: CREAM });
    const words = { x: width / 2, maxWidth: 220, colour: CREAM, shadow: '#7a1810' };
    paintWords(context, 'पान', { ...words, y: 210, size: 92 });
    paintWords(context, 'शॉप', { ...words, y: 296, size: 78 });
    drawAge(context, width, height, 40, random);
  },
  // Below the counter: three painted panels.
  paanFront(context, width, height, random) {
    drawBoards(context, width, height, 64, random);
    const wide = width / 3;
    for (let i = 0; i < 3; i++) {
      context.save();
      context.translate(i * wide, 0);
      context.fillStyle = i === 1 ? RED : '#e0b43a';
      context.fillRect(16, 26, wide - 32, height - 52);
      drawFrame(context, wide, height, 22, 3, CREAM);
      if (i === 1) {
        const words = { x: wide / 2, maxWidth: wide - 56, shadow: '#3a0a08' };
        paintWords(context, 'उधार', { ...words, y: 92, size: 50, colour: CREAM });
        paintWords(context, 'बंद', { ...words, y: 152, size: 50, colour: YELLOW });
      } else drawLeaf(context, wide / 2, height / 2 - 6, 52, { edge: CREAM });
      context.restore();
    }
    drawAge(context, width, height, 40, random);
  },
  paintedBoards: (context, width, height, random) => {
    drawBoards(context, width, height, 32, random);
    drawAge(context, width, height, 20, random);
  },
  // See-through around the leaf, whose stalk is at the top.
  betelLeaf(context) {
    context.fillStyle = '#5d8a34';
    context.fillRect(61, 2, 6, 34);
    drawLeaf(context, 64, 62, 58, { colour: '#2c7a2a', vein: '#86b356' });
    traceLeaf(context, 64, 62, 58);
    const shine = context.createLinearGradient(10, 10, 118, 100);
    shine.addColorStop(0.2, 'rgba(210,240,150,0.32)');
    shine.addColorStop(0.55, 'rgba(210,240,150,0)');
    shine.addColorStop(1, 'rgba(0,30,0,0.35)');
    context.fillStyle = shine;
    context.fill();
  },
  // Red cotton that is kept wet, with darker patches.
  wetCloth(context, width, height, random) {
    fillAll(context, '#a51d20', width, height);
    for (let i = 0; i < 12; i++)
      fillOval(
        context,
        'rgba(70,6,12,0.22)',
        random() * width,
        random() * height,
        14 + random() * 26,
        8 + random() * 14
      );
    drawFolds(context, width, height, 9, random, { strength: 0.22 });
    context.fillStyle = '#d9a63a';
    context.fillRect(0, height - 11, width, 4);
  },
  // Corrugated sheets with rust along the ridges and where they overlap.
  rustyTin(context, width, height, random) {
    drawSpeckled(context, width, height, '#8c908e', random, 60);
    for (let i = 0; i < 26; i++) {
      const [x, y] = [random() * width, random() * height];
      const patch = context.createRadialGradient(x, y, 0, x, y, 12 + random() * 26);
      patch.addColorStop(0, 'rgba(122,66,32,0.55)');
      patch.addColorStop(1, 'rgba(122,66,32,0)');
      fillAll(context, patch, width, height);
    }
    fillArea(context, 'rgba(60,32,18,0.6)', [0, 96, 128, 95, 128, 99, 0, 100]);
    for (let x = 8; x < width; x += 24) fillOval(context, '#3a3c3c', x, 90, 2.2);
  }
};
