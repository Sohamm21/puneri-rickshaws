import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { FONT } from './signAtlas.js';

const SEED = 250;
const SIZE = 1024;
const GARMENT = { width: 128, height: 192 };

// Where every picture is on the texture, as [x, y, width, height] in pixels from the top left.
const garments = Object.fromEntries(
  ['tee', 'striped', 'checked', 'kurta', 'printed', 'top', 'blackTee', 'longKurta'].map(
    (name, i) => [name, [i * GARMENT.width, 0, GARMENT.width, GARMENT.height]]
  )
);
export const STALL_PICTURES = {
  ...garments,
  jewellery: [0, 192, 320, 192],
  sunglasses: [320, 192, 320, 192],
  phoneCovers: [640, 192, 320, 192],
  white: [968, 200, 48, 48],
  wood: [964, 256, 56, 124],
  clothFlowers: [0, 384, 256, 128],
  clothChecks: [256, 384, 256, 128],
  clothStripes: [512, 384, 256, 128],
  clothPlain: [768, 384, 256, 128],
  tarpaulin: [0, 512, 256, 192],
  stripedRoof: [256, 512, 256, 192],
  patchedRoof: [512, 512, 256, 192],
  umbrella: [768, 512, 256, 192],
  foldedTop: [0, 704, 128, 128],
  foldedSide: [128, 704, 256, 64],
  sackcloth: [128, 768, 128, 64],
  cardboard: [256, 768, 128, 64],
  chappals: [384, 704, 384, 128],
  bangles: [768, 704, 256, 128],
  spines: [0, 832, 512, 96],
  covers: [512, 832, 384, 96],
  priceFixed: [896, 832, 128, 96],
  priceAny: [896, 928, 128, 96],
  handbag: [0, 928, 128, 96],
  backpack: [128, 928, 128, 96],
  tote: [256, 928, 128, 96],
  belts: [384, 928, 128, 96],
  trays: [512, 928, 384, 96]
};
export const GARMENT_NAMES = Object.keys(garments);
const DYES = [
  '#b3261f',
  '#27407a',
  '#d9b02c',
  '#1f8a86',
  '#a3245e',
  '#e4dcc6',
  '#2c5a45',
  '#25262b',
  '#cf7a52'
];

const pick = (list, random) => list[Math.floor(random() * list.length)];

function fillAll(context, colour, width, height) {
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
}

// Fills a shape through points given as x, y, x, y and so on.
function fillArea(context, colour, points) {
  context.fillStyle = colour;
  context.beginPath();
  for (let i = 0; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
  context.fill();
}

function fillOval(context, colour, x, y, radiusX, radiusY = radiusX) {
  context.fillStyle = colour;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.fill();
}

function drawRing(context, colour, thickness, x, y, radiusX, radiusY = radiusX) {
  context.strokeStyle = colour;
  context.lineWidth = thickness;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.stroke();
}

// Lines across, or from top to bottom if `isUpright`.
function drawLines(
  context,
  width,
  height,
  spacing,
  thickness,
  colour,
  isUpright = false
) {
  context.fillStyle = colour;
  for (let at = 0; at < (isUpright ? width : height); at += spacing) {
    if (isUpright) context.fillRect(at, 0, thickness, height);
    else context.fillRect(0, at, width, thickness);
  }
}

// Dark hollows and pale ridges that run down cloth, starting `from` pixels below its top.
function drawFolds(
  context,
  width,
  height,
  count,
  random,
  { from = 0, strength = 0.28 } = {}
) {
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.2 + random() * 0.6) / count) * width;
    const fold = context.createLinearGradient(x - 7, 0, x + 9, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0)');
    fold.addColorStop(0.45, `rgba(0,0,0,${strength})`);
    fold.addColorStop(0.6, `rgba(255,255,255,${strength * 0.6})`);
    fold.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = fold;
    const top = from + random() * height * 0.15;
    context.fillRect(x - 7, top, 16, height - top);
  }
}

// Small flowers all over.
function drawPrint(context, width, height, spacing, colours, random) {
  for (let y = spacing / 2; y < height; y += spacing) {
    for (let x = spacing / 2; x < width; x += spacing) {
      const middle = x + (Math.round(y / spacing) % 2) * (spacing / 2);
      const colour = pick(colours, random);
      for (let petal = 0; petal < 5; petal++) {
        const angle = (petal / 5) * Math.PI * 2;
        const reach = spacing * 0.17;
        const petalX = middle + Math.cos(angle) * reach;
        fillOval(context, colour, petalX, y + Math.sin(angle) * reach, spacing * 0.13);
      }
    }
  }
}

// A plain ground with short dark and pale marks, as on wood, sacks and cardboard.
function drawSpeckled(context, width, height, colour, random, count) {
  fillAll(context, colour, width, height);
  for (let i = 0; i < count; i++) {
    context.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,240,210,0.13)';
    context.fillRect(random() * width, random() * height, 3 + random() * 12, 1.5);
  }
}

// What colour each garment has, whether it is long, and what is printed on it.
const GARMENTS = {
  tee: {
    colour: '#d9b02c',
    decorate(context) {
      fillOval(context, '#b3261f', 64, 82, 19);
      context.fillStyle = '#fff6dc';
      context.font = `bold 21px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('पुणे', 64, 90);
    }
  },
  striped: {
    colour: '#e6e2d6',
    decorate: (context) => drawLines(context, 128, 192, 15, 7, '#2b4b86')
  },
  checked: {
    colour: '#b23a34',
    decorate(context) {
      drawLines(context, 128, 192, 17, 7, 'rgba(25,30,60,0.55)');
      drawLines(context, 128, 192, 17, 7, 'rgba(25,30,60,0.55)', true);
      context.fillStyle = '#f0e6d4';
      for (let y = 40; y < 130; y += 16) context.fillRect(63, y, 3, 3);
    }
  },
  kurta: {
    colour: '#e4dcc6',
    isLong: true,
    decorate(context) {
      context.fillStyle = '#9a6b24';
      context.fillRect(60, 14, 8, 52);
      context.fillRect(0, 176, 128, 5);
    }
  },
  printed: {
    colour: '#a3245e',
    isLong: true,
    decorate(context, random) {
      drawPrint(context, 128, 192, 17, ['#f0c04a', '#f3a9c2'], random);
      context.fillStyle = '#e0a92e';
      context.fillRect(0, 170, 128, 13);
    }
  },
  top: {
    colour: '#1f8a86',
    decorate: (context, random) =>
      drawPrint(context, 128, 192, 13, ['#f4efdc', '#bfe3da'], random)
  },
  blackTee: {
    colour: '#25262b',
    decorate(context) {
      fillArea(context, '#e86a1f', [64, 58, 86, 98, 42, 98]);
      fillArea(context, '#f3d34e', [64, 72, 77, 96, 51, 96]);
      context.fillStyle = '#ece8dc';
      context.fillRect(40, 104, 48, 5);
    }
  },
  longKurta: {
    colour: '#27407a',
    isLong: true,
    decorate(context) {
      drawLines(context, 128, 192, 21, 2, 'rgba(240,200,90,0.8)', true);
      context.fillStyle = '#e0b040';
      context.fillRect(0, 168, 128, 5);
      context.fillRect(0, 177, 128, 3);
      context.fillRect(57, 14, 14, 44);
    }
  }
};

// The outline of a garment with both sleeves and an uneven hem.
function traceGarment(context, hem, sleeve, flare) {
  context.beginPath();
  context.moveTo(46, 12);
  context.lineTo(26, 20);
  context.lineTo(4, sleeve - 4);
  context.lineTo(22, sleeve + 4);
  context.lineTo(33, 58);
  context.lineTo(31 - flare, hem - 3);
  context.quadraticCurveTo(48, hem + 5, 64, hem - 2);
  context.quadraticCurveTo(82, hem - 7, 97 + flare, hem);
  context.lineTo(95, 58);
  context.lineTo(106, sleeve + 4);
  context.lineTo(124, sleeve - 4);
  context.lineTo(102, 20);
  context.lineTo(82, 12);
  context.quadraticCurveTo(64, 30, 46, 12);
}

// Clothes on a wire hanger. What is around them stays see-through.
function drawGarment(context, name, random) {
  const { colour, isLong = false, decorate } = GARMENTS[name];
  const hem = isLong ? 186 : 142;
  context.strokeStyle = '#4c4e52';
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(64, 14);
  context.lineTo(64, 5);
  context.stroke();
  traceGarment(context, hem, isLong ? 118 : 74, isLong ? 8 : 0);
  context.clip();
  fillAll(context, colour, 128, 192);
  decorate(context, random);
  drawFolds(context, 128, hem, 6, random, { from: 55 });
  // The seams of the sleeves.
  context.strokeStyle = 'rgba(0,0,0,0.35)';
  context.lineWidth = 2.5;
  context.beginPath();
  context.moveTo(30, 22);
  context.lineTo(34, 62);
  context.moveTo(98, 22);
  context.lineTo(94, 62);
  context.stroke();
  drawRing(context, 'rgba(0,0,0,0.4)', 3, 64, 12, 17, 9);
}

// Cards with earrings on dark velvet, with necklaces between them.
function drawJewellery(context, width, height, random) {
  fillAll(context, '#2a1520', width, height);
  for (let i = 0; i < 32; i++) {
    const left = (i % 8) * 40 + 5 + random() * 3;
    const top = Math.floor(i / 8) * 48 + 5 + random() * 3;
    const metal = pick(['#e2b53c', '#d8d8d4', '#c98a4a'], random);
    const stone = pick(['#c4213c', '#1f8a5a', '#2a56a8', '#e06a9a', '#e8e4d8'], random);
    if (i % 5 === 4) {
      drawRing(context, metal, 3, left + 15, top + 14, 13, 17);
      fillOval(context, stone, left + 15, top + 33, 5, 6);
      continue;
    }
    context.fillStyle = pick(['#efe9da', '#e6d3da', '#d5dfe2'], random);
    context.fillRect(left, top, 30, 38);
    for (const x of [left + 8, left + 22]) {
      fillOval(context, metal, x, top + 9, 3);
      // A small bell with a stone below it.
      const y = top + 25;
      fillArea(context, metal, [x - 2, y - 12, x + 2, y - 12, x + 6, y, x - 6, y]);
      fillOval(context, stone, x, top + 28, 3);
    }
  }
}

function drawSunglasses(context, width, height, random) {
  fillAll(context, '#e9e5d9', width, height);
  for (let i = 0; i < 25; i++) {
    const x = (i % 5) * 64 + 32 + (random() - 0.5) * 6;
    const y = Math.floor(i / 5) * 38 + 19;
    context.fillStyle = 'rgba(60,50,40,0.35)';
    context.fillRect(x - 34, y + 12, 68, 3);
    const frame = pick(['#1c1c1f', '#7a3a1c', '#b3221e', '#c79a30', '#26488a'], random);
    const glass = pick(['#22262c', '#3b2a20', '#1d4a6e', '#5a2a5e', '#2f5a3c'], random);
    const round = random() < 0.4 ? 10 : 7.5;
    for (const middle of [x - 13, x + 13]) {
      fillOval(context, glass, middle, y, 11, round);
      drawRing(context, frame, 3, middle, y, 11, round);
      fillOval(context, 'rgba(255,255,255,0.65)', middle - 4, y - 3, 3, 1.6);
    }
    context.fillStyle = frame;
    context.fillRect(x - 3, y - 4, 6, 3);
  }
}

const COVERS = [
  '#d42a5c',
  '#1f1f24',
  '#2f8fc4',
  '#f0b428',
  '#6a3a9c',
  '#3f9a5a',
  '#e4672a'
];

function drawPhoneCovers(context, width, height, random) {
  fillAll(context, '#c9cdcf', width, height);
  for (let i = 0; i < 27; i++) {
    const x = (i % 9) * 35.5 + 4 + random() * 2;
    const y = Math.floor(i / 9) * 63 + 6;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.fillRect(x + 2, y + 3, 27, 52);
    context.fillStyle = pick(COVERS, random);
    context.fillRect(x, y, 27, 52);
    const second = pick(['#ffffff', '#f3c83a', '#1c2a4a', '#f08aa8'], random);
    if (random() < 0.5) fillOval(context, second, x + 13, y + 33, 8);
    else
      fillArea(context, second, [x, y + 40, x + 27, y + 22, x + 27, y + 34, x, y + 50]);
    fillOval(context, '#15161a', x + 7, y + 8, 4);
  }
}

const CLOTHS = {
  clothFlowers(context, width, height, random) {
    fillAll(context, '#8f1f34', width, height);
    drawPrint(context, width, height, 24, ['#f0c65a', '#f4ead2', '#e88a9c'], random);
  },
  clothChecks(context, width, height) {
    fillAll(context, '#e8e2d2', width, height);
    drawLines(context, width, height, 24, 12, 'rgba(32,84,140,0.6)');
    drawLines(context, width, height, 24, 12, 'rgba(32,84,140,0.6)', true);
  },
  clothStripes(context, width, height) {
    fillAll(context, '#d99a2a', width, height);
    drawLines(context, width, height, 32, 9, '#7a2a1a', true);
    drawLines(context, width, height, 32, 3, '#1f6a4a', true);
  },
  clothPlain(context, width, height) {
    fillAll(context, '#2f6a58', width, height);
    context.fillStyle = '#e0b84a';
    context.fillRect(0, height - 14, width, 5);
  }
};

// Cloth that hangs down over the edge of a table, dusty along its hem.
function drawTablecloth(context, name, width, height, random) {
  CLOTHS[name](context, width, height, random);
  drawFolds(context, width, height, 13, random, { from: 8, strength: 0.34 });
  const dust = context.createLinearGradient(0, height * 0.6, 0, height);
  dust.addColorStop(0, 'rgba(120,98,70,0)');
  dust.addColorStop(1, 'rgba(112,90,62,0.55)');
  fillAll(context, dust, width, height);
}

const ROOFS = {
  tarpaulin: '#2563ad',
  stripedRoof: '#e4d9b8',
  patchedRoof: '#d3a326',
  umbrella: '#ffffff'
};

// A piece of another sheet, sewn on by hand.
function drawPatch(context, x, y) {
  context.save();
  context.translate(x, y);
  context.rotate(0.12);
  context.fillStyle = '#3f7ab0';
  context.fillRect(0, 0, 62, 52);
  context.strokeStyle = '#2a2a2a';
  context.setLineDash([5, 4]);
  context.lineWidth = 2;
  context.strokeRect(4, 4, 54, 44);
  context.restore();
}

// Short creases in all directions, each with a dark and a pale side.
function drawCreases(context, width, height, count, random) {
  context.lineWidth = 2;
  for (let i = 0; i < count; i++) {
    const [x, y] = [random() * width, random() * height];
    const turn = random() * Math.PI;
    const reach = 14 + random() * 38;
    for (const [shift, colour] of [
      [0, 'rgba(0,0,0,0.16)'],
      [2, 'rgba(255,255,255,0.2)']
    ]) {
      context.strokeStyle = colour;
      context.beginPath();
      context.moveTo(x + shift, y + shift);
      context.lineTo(
        x + Math.cos(turn) * reach + shift,
        y + Math.sin(turn) * reach + shift
      );
      context.stroke();
    }
  }
}

// A sheet of plastic or cloth, creased where it was folded, with eyelets along its hem.
function drawRoof(context, name, width, height, random) {
  fillAll(context, ROOFS[name], width, height);
  if (name === 'stripedRoof') drawLines(context, width, height, 32, 16, '#b8322a', true);
  if (name === 'patchedRoof') drawPatch(context, width * 0.6, height * 0.35);
  drawCreases(context, width, height, 34, random);
  context.fillStyle = 'rgba(255,255,255,0.14)';
  for (const share of [0.25, 0.5, 0.75]) {
    context.fillRect(width * share, 0, 2.5, height);
    context.fillRect(0, height * share, width, 2.5);
  }
  // One side that the sun has faded.
  const faded = context.createLinearGradient(0, 0, width, 0);
  faded.addColorStop(0, 'rgba(238,230,208,0.38)');
  faded.addColorStop(0.6, 'rgba(238,230,208,0)');
  fillAll(context, faded, width, height);
  if (name === 'umbrella') return;
  for (let x = 10; x < width; x += 39) {
    for (const y of [7, height - 7]) {
      drawRing(context, '#d8d8d2', 2.5, x, y, 4);
      fillOval(context, '#22262c', x, y, 2.4);
    }
  }
}

// A pile from the side: the rounded edge of every folded piece in its own colour.
function drawFoldedSide(context, width, height) {
  const layers = 5;
  const thick = height / layers;
  for (let i = 0; i < layers; i++) {
    const y = i * thick;
    context.fillStyle = DYES[(i * 4 + 1) % DYES.length];
    context.fillRect(0, y, width, thick);
    const round = context.createLinearGradient(0, y, 0, y + thick);
    round.addColorStop(0, 'rgba(0,0,0,0.45)');
    round.addColorStop(0.35, 'rgba(255,255,255,0.18)');
    round.addColorStop(1, 'rgba(0,0,0,0.55)');
    context.fillStyle = round;
    context.fillRect(0, y, width, thick);
  }
}

// Pairs of chappals laid out on a cloth.
function drawChappals(context, width, height, random) {
  drawSpeckled(context, width, height, '#6b5a78', random, 60);
  for (let i = 0; i < 16; i++) {
    const sole = pick(['#8a4a22', '#5a2c16', '#c08a4a', '#2a2426'], random);
    const strap = pick(['#3a1c10', '#d8a83a', '#b3261f', '#d8408a'], random);
    for (const side of [0, 19]) {
      const x = (i % 8) * 48 + 14 + side + random() * 2;
      const y = Math.floor(i / 8) * 62 + 33 + random() * 4;
      fillOval(context, 'rgba(0,0,0,0.35)', x + 2, y + 2, 8.5, 24);
      fillOval(context, sole, x, y, 8.5, 24);
      fillArea(context, strap, [x - 8, y + 3, x, y - 12, x + 8, y + 3, x, y - 5]);
    }
  }
}

// Bangles side by side on a rod, which the picture is wrapped around.
function drawBangles(context, width, height, random) {
  for (let x = 0; x < width; x += 8) {
    context.fillStyle = pick(
      ['#c4213c', '#1f8a5a', '#e2b53c', '#2a56a8', '#d8408a'],
      random
    );
    context.fillRect(x, 0, 7, height);
    context.fillStyle = 'rgba(255,255,255,0.45)';
    context.fillRect(x + 2, 0, 1.6, height);
    context.fillStyle = 'rgba(0,0,0,0.6)';
    context.fillRect(x + 7, 0, 1, height);
  }
}

const SPINES = [
  '#8c2a22',
  '#24507a',
  '#d6b13c',
  '#e6ddc8',
  '#2f6a48',
  '#5a3068',
  '#c66a2a'
];

// The backs of second-hand books in a row, all of different height.
function drawSpines(context, width, height, random) {
  fillAll(context, '#1b1512', width, height);
  let x = 0;
  while (x < width) {
    const wide = 11 + random() * 15;
    const top = random() * 16;
    context.fillStyle = pick(SPINES, random);
    context.fillRect(x, top, wide - 1.5, height - top);
    context.fillStyle = 'rgba(255,245,215,0.75)';
    context.fillRect(x + wide * 0.32, top + 16, wide * 0.26, 30 + random() * 24);
    context.fillRect(x + 1, top + 7, wide - 4, 2);
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.fillRect(x + wide - 4, top, 2.5, height);
    x += wide;
  }
}

// Books that lie flat, a little untidy.
function drawCovers(context, width, height, random) {
  drawSpeckled(context, width, height, '#5a4630', random, 40);
  for (let i = 0; i < 12; i++) {
    context.save();
    context.translate((i % 6) * 64 + 32, Math.floor(i / 6) * 46 + 25);
    context.rotate((random() - 0.5) * 0.35);
    context.fillStyle = '#efe6d0';
    context.fillRect(-26, -19, 54, 40);
    context.fillStyle = pick(DYES, random);
    context.fillRect(-28, -21, 54, 40);
    context.fillStyle = 'rgba(255,248,225,0.85)';
    context.fillRect(-20, -13, 26, 5);
    fillOval(context, pick(DYES, random), 12, 6, 8);
    context.restore();
  }
}

// Boxes with rings and clips, from above.
function drawTrays(context, width, height, random) {
  drawSpeckled(context, width, height, '#6e2438', random, 40);
  for (let left = 4; left < width; left += 64) {
    context.fillStyle = '#e6decb';
    context.fillRect(left, 6, 56, 84);
    context.fillStyle = '#33222e';
    context.fillRect(left + 4, 10, 48, 76);
    for (let ring = 0; ring < 15; ring++) {
      const metal = pick(['#e2b53c', '#dcdcd6', '#d8408a', '#4aa0c8'], random);
      const y = 19 + Math.floor(ring / 3) * 14.5;
      drawRing(context, metal, 2.5, left + 12 + (ring % 3) * 16, y, 5);
    }
  }
}

// Written by hand with a marker on a piece of a box.
const PRICES = {
  priceFixed: [
    { text: '₹200', y: 28, size: 40, colour: '#b0201c' },
    { text: 'FIXED!', y: 58, size: 22, colour: '#1a1a1c' },
    { text: 'Bargaining nahi', y: 81, size: 16, colour: '#1a1a1c' }
  ],
  priceAny: [
    { text: 'कोणतेही', y: 24, size: 26, colour: '#1a1a1c' },
    { text: '₹100', y: 60, size: 42, colour: '#1c4a9c' }
  ]
};

function drawPrice(context, name, width, height, random) {
  drawSpeckled(context, width, height, '#b98f5c', random, 40);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const { text, y, size, colour } of PRICES[name]) {
    context.save();
    context.translate(width / 2, y);
    context.rotate((random() - 0.5) * 0.09);
    context.font = `bold ${size}px "Segoe Print", "Comic Sans MS", ${FONT}`;
    context.fillStyle = colour;
    context.fillText(text, 0, 0, width - 8);
    context.restore();
  }
}

const BAGS = {
  handbag: { colour: '#9c2f3c', trim: '#e0b84a', corner: 16 },
  backpack: { colour: '#24406e', trim: '#d8622a', corner: 16 },
  tote: { colour: '#d8c79a', trim: '#7a3a1c', corner: 3 }
};

// A bag that hangs by its handle.
function drawBag(context, name) {
  const { colour, trim, corner } = BAGS[name];
  drawRing(context, trim, 6, 64, 32, 19, 26);
  context.fillStyle = colour;
  context.beginPath();
  context.roundRect(24, 32, 80, 62, corner);
  context.fill();
  context.fillStyle = 'rgba(0,0,0,0.22)';
  context.fillRect(28, 80, 72, 12);
  context.fillStyle = trim;
  context.fillRect(26, 50, 76, 5);
  fillOval(context, '#f2e2a8', 64, 53, 4.5);
}

function drawBelts(context) {
  ['#3a2216', '#17171a', '#8a5226', '#5a2c16', '#c09a62'].forEach((colour, i) => {
    const x = 10 + i * 23;
    context.fillStyle = colour;
    context.fillRect(x, 4, 14, 90 - (i % 2) * 7);
    context.fillStyle = '#d2d2c8';
    context.fillRect(x - 2, 5, 18, 12);
    context.fillStyle = colour;
    context.fillRect(x + 3, 8, 8, 6);
  });
}

const OTHERS = {
  jewellery: drawJewellery,
  sunglasses: drawSunglasses,
  phoneCovers: drawPhoneCovers,
  foldedSide: drawFoldedSide,
  chappals: drawChappals,
  bangles: drawBangles,
  spines: drawSpines,
  covers: drawCovers,
  trays: drawTrays,
  belts: drawBelts,
  white: (context, width, height) => fillAll(context, '#ffffff', width, height),
  wood: (context, width, height, random) =>
    drawSpeckled(context, width, height, '#80613f', random, 70),
  sackcloth: (context, width, height, random) =>
    drawSpeckled(context, width, height, '#b9a072', random, 150),
  cardboard(context, width, height, random) {
    drawSpeckled(context, width, height, '#a97f4e', random, 40);
    context.fillStyle = 'rgba(225,205,160,0.7)';
    context.fillRect(width * 0.42, 0, 18, height);
  },
  foldedTop(context, width, height, random) {
    fillAll(context, '#ffffff', width, height);
    drawLines(context, width, height, 18, 5, 'rgba(0,0,0,0.12)');
    fillArea(context, 'rgba(0,0,0,0.35)', [44, 0, 84, 0, 64, 26]);
    drawFolds(context, width, height, 4, random, { strength: 0.12 });
  }
};

function drawPicture(context, name, width, height, random) {
  if (GARMENTS[name]) drawGarment(context, name, random);
  else if (CLOTHS[name]) drawTablecloth(context, name, width, height, random);
  else if (ROOFS[name]) drawRoof(context, name, width, height, random);
  else if (PRICES[name]) drawPrice(context, name, width, height, random);
  else if (BAGS[name]) drawBag(context, name);
  else OTHERS[name](context, width, height, random);
}

// Everything that a stall is made of and sells, in one texture.
export function createStallTexture() {
  const random = createRandom(SEED);
  const texture = createCanvasTexture(SIZE, SIZE, (context) => {
    for (const [name, [x, y, width, height]] of Object.entries(STALL_PICTURES)) {
      context.save();
      context.beginPath();
      context.rect(x, y, width, height);
      context.clip();
      context.translate(x, y);
      drawPicture(context, name, width, height, random);
      context.restore();
    }
  });
  texture.anisotropy = 8;
  return texture;
}

// The place on the texture of a point on a picture, `across` and `up` from 0 to 1. It stays clear of
// the pictures beside it.
export function findOnStall(name, across, up) {
  const [x, y, width, height] = STALL_PICTURES[name];
  const inset = (value, size) => (value * (size - 4) + 2) / SIZE;
  return [x / SIZE + inset(across, width), 1 - (y + height) / SIZE + inset(up, height)];
}
