import { createRandom } from '../../../shared/random.js';

// The back walls of the shops, painted flat. Colours are muted and shapes soft, because sharp and
// bright ones flicker when driving past. All sizes are pixels of one picture.
export const PICTURE = { width: 512, height: 256 };
const FLOOR_LINE = 236;
const CLOTH = [
  '#7a3a40',
  '#46567c',
  '#a5854a',
  '#b9ae98',
  '#47685a',
  '#94566f',
  '#4f7376'
];
const CARTONS = [
  '#a9a294',
  '#8c9aa3',
  '#a27f62',
  '#738a7c',
  '#a56a5c',
  '#b8ab86',
  '#6f7690'
];
const SPINES = [
  '#7b3d36',
  '#3f5a74',
  '#9b8550',
  '#4d6b52',
  '#8a7f70',
  '#6a4c68',
  '#a9a08c'
];
const LEATHER = ['#4a3528', '#2f3034', '#6b4a35', '#54424e', '#3c4a58', '#7a6048'];
const PALE = ['#c9cdc6', '#b7c6bd', '#c8bfae', '#a9bcc6', '#cbb6a4'];
const MITHAI = ['#c08a3e', '#b9a27a', '#a8623a', '#8f9a5e', '#c7b58d', '#a5545a'];

export const pickColour = (colours, random) =>
  colours[Math.floor(random() * colours.length)];

export function fillBox(context, x, y, width, height, colour) {
  context.fillStyle = colour;
  context.fillRect(x, y, width, height);
}

export function fillCircle(context, x, y, radius, colour) {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

// Every item stands on `bottom`, fills `width` and is at most `height` tall.
const ITEMS = {
  folded(context, { x, bottom, width, height, random }) {
    for (let y = bottom - 7; y > bottom - height * 0.85; y -= 8) {
      fillBox(context, x + 2, y, width - 4, 7, pickColour(CLOTH, random));
    }
  },
  hanging(context, { x, bottom, width, height, random }) {
    const length = height * (0.65 + random() * 0.3);
    fillBox(
      context,
      x + 1,
      bottom - height,
      width - 2,
      length,
      pickColour(CLOTH, random)
    );
    fillBox(context, x + width - 4, bottom - height, 3, length, 'rgba(20,16,14,0.35)');
  },
  carton(context, { x, bottom, width, height, random }) {
    const tall = height * (0.5 + random() * 0.4);
    fillBox(context, x + 1, bottom - tall, width - 2, tall, pickColour(CARTONS, random));
    fillBox(context, x + 4, bottom - tall * 0.6, width - 8, tall * 0.25, '#cfc9ba');
  },
  medicine(context, { x, bottom, width, height, random }) {
    const tall = height * (0.55 + random() * 0.35);
    fillBox(context, x + 1, bottom - tall, width - 2, tall, pickColour(PALE, random));
    fillBox(
      context,
      x + 1,
      bottom - tall * 0.5,
      width - 2,
      4,
      pickColour(CARTONS, random)
    );
  },
  book(context, { x, bottom, width, height, random }) {
    const tall = height * (0.7 + random() * 0.22);
    fillBox(context, x, bottom - tall, width - 1, tall, pickColour(SPINES, random));
  },
  shoes(context, { x, bottom, width, random }) {
    const colour = pickColour(LEATHER, random);
    for (const left of [x + 2, x + width / 2]) {
      fillBox(context, left, bottom - 8, width / 2 - 4, 8, colour);
      fillBox(context, left, bottom - 15, width / 5, 9, colour);
    }
  },
  bag(context, { x, bottom, width, height, random }) {
    const tall = height * 0.66;
    context.strokeStyle = '#2b2624';
    context.lineWidth = 3;
    context.strokeRect(x + width * 0.35, bottom - tall - 9, width * 0.3, 14);
    fillBox(context, x + 3, bottom - tall, width - 6, tall, pickColour(LEATHER, random));
    fillBox(context, x + 7, bottom - tall * 0.5, width - 14, 3, 'rgba(210,190,150,0.45)');
  },
  jar(context, { x, bottom, width, height, random }) {
    const tall = height * 0.72;
    fillBox(context, x + 2, bottom - tall, width - 4, tall, pickColour(MITHAI, random));
    fillBox(context, x + 1, bottom - tall - 5, width - 2, 6, '#7d3a30');
  },
  clock(context, { x, bottom, width, height, random }) {
    const middle = bottom - height / 2;
    const radius = width * (0.2 + random() * 0.2);
    const face = pickColour(['#9c9683', '#8f8c80', '#a59a80', '#5b5650'], random);
    fillCircle(context, x + width / 2, middle, radius, pickColour(LEATHER, random));
    fillCircle(context, x + width / 2, middle, radius * 0.76, face);
    fillBox(
      context,
      x + width / 2 - 1,
      middle - radius * 0.6,
      2,
      radius * 0.6,
      '#3a3632'
    );
  },
  poster(context, { x, bottom, width, height, random }) {
    const skies = ['#8fa9b5', '#b59a7a', '#7f9a86', '#a78e9c'];
    fillBox(context, x + 4, bottom - height + 6, width - 8, height - 14, '#cfc8b8');
    fillBox(
      context,
      x + 8,
      bottom - height + 10,
      width - 16,
      height * 0.45,
      pickColour(skies, random)
    );
    fillBox(context, x + 8, bottom - height * 0.5, width - 16, height * 0.14, '#6c7560');
  },
  phone(context, { x, bottom, width, height, random }) {
    fillBox(context, x + 3, bottom - height * 0.8, width - 6, height * 0.76, '#c3c4c0');
    const screen = pickColour(['#33485e', '#5c4a5f', '#3f5c58', '#2b2e33'], random);
    fillBox(context, x + 7, bottom - height * 0.72, width - 14, height * 0.52, screen);
  },
  ball(context, { x, bottom, width, random }) {
    const colour = pickColour(['#9c5136', '#bdb7a6', '#5d7a4b', '#7b3036'], random);
    fillCircle(context, x + width / 2, bottom - width * 0.42, width * 0.4, colour);
  }
};

// Rows of shelves from the floor up, with a thing every `itemWidth` pixels and some gaps.
function drawShelves(
  context,
  { wall, wood, item, rows, itemWidth, gaps = 0.08 },
  random
) {
  fillBox(context, 0, 0, PICTURE.width, PICTURE.height, wall);
  const top = 30;
  const rowHeight = (FLOOR_LINE - top) / rows;
  for (let row = 0; row < rows; row++) {
    const bottom = top + (row + 1) * rowHeight;
    fillBox(
      context,
      0,
      bottom - rowHeight,
      PICTURE.width,
      rowHeight,
      'rgba(24,18,14,0.3)'
    );
    const height = rowHeight - 6;
    for (let x = 4; x + itemWidth <= PICTURE.width; x += itemWidth) {
      if (random() < gaps) continue;
      ITEMS[item](context, { x, bottom: bottom - 4, width: itemWidth, height, random });
    }
    fillBox(context, 0, bottom - 4, PICTURE.width, 5, wood);
    // The shelf above keeps the light off the tops of things.
    const shade = context.createLinearGradient(0, bottom - rowHeight, 0, bottom);
    shade.addColorStop(0, 'rgba(15,11,8,0.5)');
    shade.addColorStop(0.45, 'rgba(15,11,8,0)');
    context.fillStyle = shade;
    context.fillRect(0, bottom - rowHeight, PICTURE.width, rowHeight);
  }
  for (let x = 0; x <= PICTURE.width; x += 128) {
    fillBox(context, x - 3, top, 6, FLOOR_LINE - top, wood);
  }
}

// Mirrors over a long shelf, as in a barber's shop.
function drawMirrors(context) {
  fillBox(context, 0, 0, PICTURE.width, PICTURE.height, '#a9b3ae');
  for (let x = 18; x < PICTURE.width; x += 124) {
    const glass = context.createLinearGradient(x, 50, x + 100, 160);
    glass.addColorStop(0, '#93a4a8');
    glass.addColorStop(0.5, '#5f7176');
    glass.addColorStop(1, '#7b8d90');
    fillBox(context, x - 4, 46, 108, 114, '#5a4433');
    context.fillStyle = glass;
    context.fillRect(x, 50, 100, 106);
    fillBox(context, x, 168, 100, 7, '#6a5138');
    for (let i = 0; i < 6; i++) {
      fillBox(context, x + 8 + i * 15, 154, 7, 14, CARTONS[i]);
    }
  }
  fillBox(context, 0, 200, PICTURE.width, 56, '#6d7c7c');
}

// The far wall of a restaurant: panelling, framed pictures, a menu board and the kitchen hatch.
function drawDiningWall(context, random) {
  fillBox(context, 0, 0, PICTURE.width, PICTURE.height, '#b39f7d');
  fillBox(context, 0, 150, PICTURE.width, 106, '#5f412d');
  for (let x = 0; x < PICTURE.width; x += 32) fillBox(context, x, 150, 2, 106, '#4a3122');
  fillBox(context, 0, 146, PICTURE.width, 5, '#7c5a3f');
  for (const x of [24, 392]) {
    ITEMS.poster(context, { x, bottom: 132, width: 84, height: 76, random });
  }
  fillBox(context, 140, 48, 96, 82, '#2c3330');
  for (let y = 60; y < 122; y += 11)
    fillBox(context, 150, y, 60 + random() * 14, 3, '#a9a897');
  fillBox(context, 262, 62, 104, 76, '#c9bfa6');
  fillBox(context, 268, 68, 92, 70, '#4b3f35');
  fillBox(context, 268, 112, 92, 6, '#8f9494');
}

// A rolled-down steel shutter with a lock.
function drawShutter(context) {
  fillBox(context, 0, 0, PICTURE.width, PICTURE.height, '#7f898e');
  for (let y = 0; y < PICTURE.height; y += 9) {
    fillBox(context, 0, y, PICTURE.width, 3, '#6c767b');
    fillBox(context, 0, y + 3, PICTURE.width, 2, '#929ca0');
  }
  fillBox(context, 0, 236, PICTURE.width, 20, '#5d666a');
  for (const x of [120, 384]) fillBox(context, x, 226, 18, 14, '#40464a');
  // Rust and old paste where posters were torn off.
  fillBox(context, 60, 120, 74, 52, 'rgba(196,190,172,0.35)');
  fillBox(context, 330, 96, 48, 66, 'rgba(196,190,172,0.28)');
  fillBox(context, 0, 214, PICTURE.width, 42, 'rgba(92,60,40,0.25)');
}

const shelves = (options) => (context, random) => drawShelves(context, options, random);

// The back wall for each kind of stock.
export const SHELVES = {
  clothes: shelves({
    wall: '#a3947c',
    wood: '#6b5138',
    item: 'folded',
    rows: 4,
    itemWidth: 34
  }),
  dresses: shelves({
    wall: '#a08c8a',
    wood: '#8a8378',
    item: 'hanging',
    rows: 2,
    itemWidth: 13
  }),
  gadgets: shelves({
    wall: '#8f9aa3',
    wood: '#c1c2be',
    item: 'phone',
    rows: 4,
    itemWidth: 26
  }),
  shoes: shelves({
    wall: '#a5977f',
    wood: '#8a765a',
    item: 'shoes',
    rows: 6,
    itemWidth: 34
  }),
  books: shelves({
    wall: '#8a7a62',
    wood: '#5d4631',
    item: 'book',
    rows: 5,
    itemWidth: 8
  }),
  snacks: shelves({
    wall: '#a89a80',
    wood: '#7d6a52',
    item: 'jar',
    rows: 4,
    itemWidth: 24
  }),
  copies: shelves({
    wall: '#a6a798',
    wood: '#7f7c72',
    item: 'carton',
    rows: 4,
    itemWidth: 36
  }),
  medicines: shelves({
    wall: '#a9b1a8',
    wood: '#b9bdb6',
    item: 'medicine',
    rows: 6,
    itemWidth: 17,
    gaps: 0.03
  }),
  watches: shelves({
    wall: '#7a6c5c',
    wood: '#4c3a2c',
    item: 'clock',
    rows: 4,
    itemWidth: 44
  }),
  travel: shelves({
    wall: '#a9a392',
    wood: '#a9a392',
    item: 'poster',
    rows: 2,
    itemWidth: 84
  }),
  bags: shelves({
    wall: '#988a74',
    wood: '#6b5842',
    item: 'bag',
    rows: 3,
    itemWidth: 46
  }),
  sweets: shelves({
    wall: '#b5a27a',
    wood: '#8b8f8e',
    item: 'jar',
    rows: 4,
    itemWidth: 30
  }),
  sports: shelves({
    wall: '#93978c',
    wood: '#5f6a63',
    item: 'ball',
    rows: 4,
    itemWidth: 32
  }),
  salon: drawMirrors,
  dining: drawDiningWall,
  closed: drawShutter
};

// Draws the back wall for one kind of stock at the origin of the canvas.
export function drawShelfPicture(context, stock, seed) {
  SHELVES[stock](context, createRandom(seed));
}
