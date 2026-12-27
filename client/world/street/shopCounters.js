import { fillBox, fillCircle, pickColour, PICTURE } from './shopShelves.js';
import { createRandom } from '../../../shared/random.js';

// What stands between the door and the back wall, painted on nothing so the shelves show past it.
// All sizes are pixels of one picture, like those of shopShelves.js.
const FLOOR = PICTURE.height;
const SKINS = ['#7a5238', '#8d6244', '#694530'];
const SHIRTS = ['#8c9aa0', '#a98f6c', '#6d7f73', '#96655c', '#c0b8a6'];
const TRAYS = ['#b98238', '#b8a47c', '#a0592f', '#8a9458', '#c4b48e', '#a04c50'];
const GOODS = ['#8f8a7c', '#5e6d78', '#8c6a50', '#6a7a68', '#9a8a64'];

// The shopkeeper, seen from the waist up behind a counter.
function drawKeeper(context, x, random) {
  const shirt = pickColour(SHIRTS, random);
  context.fillStyle = shirt;
  context.beginPath();
  context.moveTo(x - 8, 114);
  context.quadraticCurveTo(x - 28, 116, x - 30, 136);
  context.lineTo(x - 32, 188);
  context.lineTo(x + 32, 188);
  context.lineTo(x + 30, 136);
  context.quadraticCurveTo(x + 28, 116, x + 8, 114);
  context.fill();
  // The arms, a little darker than the chest.
  for (const side of [-1, 1]) {
    fillBox(context, x + side * 21 - 1, 134, 2, 54, 'rgba(20, 16, 12, 0.35)');
  }
  const skin = pickColour(SKINS, random);
  fillBox(context, x - 5, 108, 10, 12, skin);
  fillCircle(context, x, 98, 13, skin);
  context.fillStyle = '#221c19';
  context.beginPath();
  context.arc(x, 95, 14, Math.PI, 0);
  context.fill();
}

// A glass showcase with shelves of small things, from `left` to `right`.
function drawShowcase(context, { left, right, wood, goods, itemWidth }, random) {
  const top = 162;
  fillBox(context, left, top, right - left, FLOOR - top, wood);
  fillBox(context, left + 5, top + 6, right - left - 10, 58, '#3f3b36');
  for (const bottom of [top + 33, top + 62]) {
    for (let x = left + 9; x + itemWidth < right - 6; x += itemWidth) {
      const height = 12 + random() * 8;
      fillBox(
        context,
        x,
        bottom - height,
        itemWidth - 3,
        height,
        pickColour(goods, random)
      );
    }
    fillBox(context, left + 5, bottom, right - left - 10, 2, '#8c9493');
  }
  // The street reflected in the glass.
  const shine = context.createLinearGradient(left, top, left + 90, top + 60);
  shine.addColorStop(0, 'rgba(190,205,210,0.32)');
  shine.addColorStop(1, 'rgba(190,205,210,0.05)');
  context.fillStyle = shine;
  context.fillRect(left + 5, top + 6, right - left - 10, 58);
  fillBox(context, left - 3, top - 4, right - left + 6, 7, '#b3b0a4');
}

function drawBarberChair(context, x) {
  fillBox(context, x - 24, 132, 48, 62, '#4b2a28');
  fillBox(context, x - 13, 116, 26, 18, '#4b2a28');
  fillBox(context, x - 32, 180, 64, 13, '#5c3532');
  fillBox(context, x - 34, 162, 7, 22, '#8e9290');
  fillBox(context, x + 27, 162, 7, 22, '#8e9290');
  fillBox(context, x - 5, 193, 10, 46, '#8e9290');
  fillBox(context, x - 22, 238, 44, 8, '#6f7372');
}

function drawTable(context, x) {
  for (const side of [-1, 1]) {
    const chair = x + side * 48;
    fillBox(context, chair - 13, 158, 26, 44, '#54382a');
    fillBox(context, chair - 13, 202, 26, 7, '#6b4a36');
    fillBox(context, chair - 13, 209, 4, 42, '#3f2b21');
    fillBox(context, chair + 9, 209, 4, 42, '#3f2b21');
  }
  fillBox(context, x - 34, 190, 68, 7, '#b9b2a2');
  fillBox(context, x - 3, 197, 6, 54, '#55524d');
  fillBox(context, x - 12, 180, 7, 10, '#c8c4b8');
  fillBox(context, x + 6, 182, 12, 8, '#8f9a98');
}

// A clothes rail, with a mannequin beside it.
function drawRail(context, random) {
  fillBox(context, 60, 128, 170, 4, '#8b8f90');
  for (const x of [66, 222]) fillBox(context, x, 128, 4, 120, '#8b8f90');
  for (let x = 74; x < 218; x += 11) {
    const length = 58 + random() * 34;
    const cloth = pickColour(
      ['#7a3a40', '#46567c', '#a5854a', '#aaa089', '#47685a'],
      random
    );
    fillBox(context, x, 132, 9, length, cloth);
  }
  fillCircle(context, 330, 96, 10, '#bfb3a0');
  fillBox(context, 326, 104, 8, 12, '#bfb3a0');
  fillBox(context, 311, 114, 38, 92, '#8a4a58');
  fillBox(context, 305, 118, 8, 44, '#8a4a58');
  fillBox(context, 347, 118, 8, 44, '#8a4a58');
  fillBox(context, 328, 206, 4, 40, '#77736c');
}

// A shop with a showcase along most of its width and somebody behind it.
const counter = (options) => (context, random) => {
  drawKeeper(context, (options.left + options.right) / 2 + 40, random);
  drawShowcase(
    context,
    { wood: '#6f5a45', goods: GOODS, itemWidth: 16, ...options },
    random
  );
};

const COUNTERS = {
  clothes: counter({ left: 250, right: 470, itemWidth: 30 }),
  dresses: drawRail,
  gadgets: counter({ left: 40, right: 360, wood: '#8f9698', itemWidth: 13 }),
  shoes: counter({ left: 330, right: 480, itemWidth: 22 }),
  books: counter({ left: 40, right: 330, itemWidth: 22 }),
  snacks: counter({ left: 30, right: 360, wood: '#8d9392', goods: TRAYS, itemWidth: 28 }),
  copies: counter({ left: 160, right: 470, wood: '#8c8574', itemWidth: 24 }),
  medicines: counter({ left: 30, right: 482, wood: '#a3aca6', itemWidth: 12 }),
  watches: counter({ left: 30, right: 400, itemWidth: 11 }),
  travel: counter({ left: 210, right: 440, wood: '#7c6048', itemWidth: 34 }),
  bags: counter({ left: 340, right: 480, itemWidth: 26 }),
  sweets: counter({ left: 24, right: 420, wood: '#a3a49c', goods: TRAYS, itemWidth: 25 }),
  sports: counter({ left: 60, right: 300, itemWidth: 20 }),
  salon(context) {
    for (const x of [90, 230, 370]) drawBarberChair(context, x);
  },
  dining(context) {
    for (const x of [100, 256, 412]) drawTable(context, x);
  },
  closed() {}
};

// Draws what is on the shop floor for one kind of stock at the origin of the canvas.
export function drawCounterPicture(context, stock, seed) {
  COUNTERS[stock](context, createRandom(seed));
}
