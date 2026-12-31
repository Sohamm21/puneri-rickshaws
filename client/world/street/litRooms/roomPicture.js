import { createRandom } from '../../../../shared/random.js';
import { createCanvasTexture } from '../../../canvasTexture.js';
import { drawText } from '../signAtlas.js';

// The one picture for all lit rooms of famous places. Sizes are pixels, and `metres` is how much of a wall or a floor one covers before
// it repeats.
export const PICTURE = { width: 1024, height: 1152 };
export const PICTURES = {
  sign: { x: 0, y: 0, width: 1024, height: 128 },
  floor: { x: 0, y: 128, width: 256, height: 256, metres: 1 },
  planks: { x: 256, y: 128, width: 256, height: 256, metres: 1.2 },
  paint: { x: 512, y: 128, width: 256, height: 256, metres: 2.6 },
  plaster: { x: 768, y: 128, width: 256, height: 256, metres: 2.4 },
  shelf: { x: 0, y: 384, width: 512, height: 256 },
  menu: { x: 512, y: 384, width: 256, height: 320 },
  photoOne: { x: 768, y: 384, width: 128, height: 160 },
  photoTwo: { x: 896, y: 384, width: 128, height: 160 },
  clock: { x: 768, y: 544, width: 128, height: 128 },
  board: { x: 0, y: 640, width: 384, height: 128 },
  dishes: { x: 768, y: 672, width: 192, height: 96 },
  smooth: { x: 384, y: 640, width: 128, height: 128, metres: 2.1 },
  granite: { x: 0, y: 768, width: 256, height: 256, metres: 1.2 },
  food: { x: 256, y: 768, width: 256, height: 256 },
  packets: { x: 512, y: 768, width: 256, height: 256 },
  sweets: { x: 768, y: 768, width: 256, height: 128 },
  view: { x: 768, y: 896, width: 256, height: 128 },
  routes: { x: 0, y: 1024, width: 128, height: 128 },
  bills: { x: 128, y: 1024, width: 128, height: 128 },
  plain: { x: 960, y: 704, width: 64, height: 64 }
};

const SEED = 1935;

// Many short strokes or spots of one colour, which are hardly seen one by one.
function scatter(context, random, { width, height }, count, drawOne) {
  for (let i = 0; i < count; i++) drawOne(random() * width, random() * height, context);
}

// Red sheets screwed on side by side, with rain and soot below the upper edge.
function drawSign(context, { width, height }, random) {
  context.fillStyle = '#9b2521';
  context.fillRect(0, 0, width, height);
  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, 'rgba(30, 6, 6, 0.42)');
  shade.addColorStop(0.22, 'rgba(30, 6, 6, 0)');
  shade.addColorStop(0.8, 'rgba(30, 6, 6, 0)');
  shade.addColorStop(1, 'rgba(40, 14, 8, 0.35)');
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);
  scatter(context, random, { width, height }, 260, (x) => {
    context.fillStyle = `rgba(48, 12, 8, ${0.05 + random() * 0.12})`;
    context.fillRect(x, 0, 1 + random() * 2, height * (0.2 + random() * 0.7));
  });
  const sheets = 8;
  for (let i = 1; i < sheets; i++) {
    const x = Math.round((i * width) / sheets);
    context.fillStyle = 'rgba(40, 6, 8, 0.75)';
    context.fillRect(x, 0, 1, height);
    context.fillStyle = 'rgba(225, 100, 90, 0.3)';
    context.fillRect(x + 1, 0, 1, height);
  }
}

// Old cement tiles: two colours in turn, each with a small star, worn paler in places.
function drawFloor(context, { width, height }, random) {
  const count = 4;
  const size = width / count;
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const isRed = (row + column) % 2 === 0;
      const [x, y] = [column * size, row * size];
      context.fillStyle = isRed ? '#7d3a2a' : '#c2b08a';
      context.fillRect(x, y, size, size);
      context.save();
      context.translate(x + size / 2, y + size / 2);
      context.fillStyle = isRed ? '#b79a6c' : '#5c3a2e';
      for (let i = 0; i < 2; i++) {
        context.rotate(Math.PI / 4);
        context.fillRect(-size * 0.15, -size * 0.15, size * 0.3, size * 0.3);
      }
      context.fillStyle = isRed ? '#5a2a20' : '#d2c4a2';
      context.fillRect(-size * 0.07, -size * 0.07, size * 0.14, size * 0.14);
      context.restore();
      context.fillStyle = `rgba(35, 26, 20, ${random() * 0.2})`;
      context.fillRect(x, y, size, size);
      context.strokeStyle = 'rgba(38, 30, 24, 0.7)';
      context.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
    }
  }
  scatter(context, random, { width, height }, 240, (x, y) => {
    context.fillStyle = `rgba(215, 200, 170, ${random() * 0.12})`;
    context.fillRect(x, y, 2 + random() * 10, 1 + random() * 3);
  });
}

// Upright boards of dark polished wood with their grain.
function drawPlanks(context, { width, height }, random) {
  const boards = 8;
  const size = width / boards;
  for (let i = 0; i < boards; i++) {
    const light = 26 + random() * 9;
    context.fillStyle = `hsl(19, 42%, ${light}%)`;
    context.fillRect(i * size, 0, size, height);
    for (let line = 0; line < 14; line++) {
      context.fillStyle = `rgba(28, 13, 8, ${0.08 + random() * 0.22})`;
      context.fillRect(i * size + random() * size, 0, 1 + random(), height);
    }
    context.fillStyle = 'rgba(12, 6, 4, 0.85)';
    context.fillRect(i * size, 0, 2, height);
    context.fillStyle = 'rgba(210, 150, 105, 0.28)';
    context.fillRect(i * size + 2, 0, 1, height);
  }
}

// Marks of the brush, scratches and hand prints on gloss paint. The colour comes from the wood below it.
function drawPaint(context, { width, height }, random) {
  context.fillStyle = '#e9e9e9';
  context.fillRect(0, 0, width, height);
  scatter(context, random, { width, height }, 700, (x, y) => {
    const tone = random() > 0.5 ? 255 : 120;
    context.fillStyle = `rgba(${tone}, ${tone}, ${tone}, ${0.05 + random() * 0.1})`;
    context.fillRect(x, y, 1, 14 + random() * 60);
  });
  scatter(context, random, { width, height }, 90, (x, y) => {
    context.fillStyle = `rgba(48, 36, 32, ${0.12 + random() * 0.3})`;
    context.fillRect(x, y, 1, 1 + random() * 5);
  });
}

// Limewash with soft stains and a few cracks.
function drawPlaster(context, { width, height }, random) {
  context.fillStyle = '#e6e6e6';
  context.fillRect(0, 0, width, height);
  scatter(context, random, { width, height }, 60, (x, y) => {
    const radius = 10 + random() * 34;
    const spot = context.createRadialGradient(x, y, 0, x, y, radius);
    spot.addColorStop(0, `rgba(105, 92, 74, ${random() * 0.16})`);
    spot.addColorStop(1, 'rgba(105, 92, 74, 0)');
    context.fillStyle = spot;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  });
  context.strokeStyle = 'rgba(70, 60, 50, 0.4)';
  for (let i = 0; i < 4; i++) {
    let [x, y] = [random() * width, random() * height];
    context.beginPath();
    context.moveTo(x, y);
    for (let step = 0; step < 7; step++) {
      x += (random() - 0.4) * 16;
      y += random() * 14;
      context.lineTo(x, y);
    }
    context.stroke();
  }
}

// Shelves behind the counter: jars of biscuits, cups, tins and bottles.
function drawShelf(context, { width, height }, random) {
  context.fillStyle = '#4a2f21';
  context.fillRect(0, 0, width, height);
  const rows = 4;
  const size = height / rows;
  const goods = ['#b98a4c', '#c9ac76', '#8f5a2c', '#d8cfb8', '#6f3126', '#4d5e4a'];
  for (let row = 0; row < rows; row++) {
    const board = (row + 1) * size - 7;
    context.fillStyle = '#291811';
    context.fillRect(0, row * size, width, size - 7);
    let x = 8;
    while (x < width - 30) {
      const wide = row === 3 ? 26 + random() * 8 : 15 + random() * 11;
      const high = (row === 1 ? 20 : 34) + random() * 14;
      const colour = goods[Math.floor(random() * goods.length)];
      context.fillStyle = colour;
      context.fillRect(x, board - high, wide, high);
      // The lid, the label and the shine on the glass.
      context.fillStyle = row === 0 ? '#8d2a22' : '#9d9786';
      context.fillRect(x + 1, board - high - 5, wide - 2, 6);
      context.fillStyle = 'rgba(236, 226, 200, 0.75)';
      if (random() > 0.45)
        context.fillRect(x + 3, board - high * 0.62, wide - 6, high * 0.3);
      context.fillStyle = 'rgba(255, 246, 224, 0.4)';
      context.fillRect(x + 2, board - high + 2, 2, high - 4);
      context.fillStyle = 'rgba(12, 7, 5, 0.45)';
      context.fillRect(x + wide - 3, board - high, 3, high);
      x += wide + 3 + random() * 5;
    }
    context.fillStyle = '#7a5138';
    context.fillRect(0, board, width, 7);
    context.fillStyle = 'rgba(230, 180, 130, 0.35)';
    context.fillRect(0, board, width, 1);
  }
  for (const x of [0, width / 3, (width * 2) / 3, width - 7]) {
    context.fillStyle = '#6b4530';
    context.fillRect(x, 0, 7, height);
  }
}

const DISHES = [
  ['इराणी चहा', '₹30'],
  ['बन मस्का', '₹50'],
  ['बन ऑम्लेट', '₹90'],
  ['अंडा भुर्जी', '₹110'],
  ['खिमा पाव', '₹180'],
  ['कॉफी', '₹40']
];

// The painted menu on the wall.
function drawMenu(context, { width, height }) {
  context.fillStyle = '#5a3a26';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#1f2b26';
  context.fillRect(9, 9, width - 18, height - 18);
  const write = (text, x, y, size, colour) =>
    drawText(context, text, { x, y, size, maxWidth: 150, colour });
  write('आजचे पदार्थ', width / 2, 38, 28, '#e6c477');
  context.fillStyle = '#b08d52';
  context.fillRect(30, 60, width - 60, 2);
  DISHES.forEach(([dish, price], i) => {
    write(dish, 88, 88 + i * 37, 24, '#e8e2d0');
    write(price, 206, 88 + i * 37, 22, '#e6c477');
  });
}

const SOUTH_INDIAN_DISHES = [
  'मसाला डोसा',
  'इडली',
  'उत्तप्पा',
  'मेदूवडा',
  'उपमा',
  'फिल्टर कॉफी'
];

// A painted board with two columns of dishes, for places that serve vegetarian food from the south.
function drawDishes(context, { width, height }) {
  context.fillStyle = '#4a2a1c';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#eee3c6';
  context.fillRect(5, 5, width - 10, height - 10);
  SOUTH_INDIAN_DISHES.forEach((dish, i) => {
    drawText(context, dish, {
      x: i % 2 === 0 ? 52 : 140,
      y: 22 + Math.floor(i / 2) * 26,
      size: 18,
      maxWidth: 78,
      colour: i % 3 === 0 ? '#7a1f22' : '#33241c'
    });
  });
}

// An old photograph of a street or of a man, in brown, in a dark frame.
function drawPhoto(context, { width, height }, hasPerson) {
  context.fillStyle = '#2b1a12';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#d9ccaa';
  context.fillRect(9, 9, width - 18, height - 18);
  const view = { x: 20, y: 20, width: width - 40, height: height - 40 };
  const sky = context.createLinearGradient(0, view.y, 0, view.y + view.height);
  sky.addColorStop(0, '#b7a37d');
  sky.addColorStop(1, '#6e573c');
  context.fillStyle = sky;
  context.fillRect(view.x, view.y, view.width, view.height);
  context.fillStyle = '#3d2c1e';
  if (hasPerson) {
    context.beginPath();
    context.arc(width / 2, height * 0.42, 17, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(width / 2, height * 0.88, 36, 44, 0, Math.PI, 0);
    context.fill();
    return;
  }
  for (const [x, wide, high] of [
    [20, 24, 62],
    [46, 30, 44],
    [80, 28, 74]
  ]) {
    context.fillRect(x, height - 34 - high, wide, high);
  }
  context.fillStyle = '#8d7655';
  context.fillRect(20, height - 36, width - 40, 16);
}

function drawClock(context, { width, height }) {
  const [x, y] = [width / 2, height / 2];
  const ring = (radius, colour) => {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  };
  // The corners are never seen, because the clock is round.
  ring(width, '#2a1810');
  ring(width * 0.41, '#e9dfc4');
  context.strokeStyle = '#1d1613';
  for (let hour = 0; hour < 12; hour++) {
    const angle = (hour / 12) * Math.PI * 2;
    context.lineWidth = hour % 3 === 0 ? 5 : 2;
    context.beginPath();
    context.moveTo(x + Math.sin(angle) * 40, y - Math.cos(angle) * 40);
    context.lineTo(x + Math.sin(angle) * 48, y - Math.cos(angle) * 48);
    context.stroke();
  }
  for (const [angle, length, thick] of [
    [3.6, 25, 5],
    [1.1, 38, 3]
  ]) {
    context.lineWidth = thick;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.sin(angle) * length, y - Math.cos(angle) * length);
    context.stroke();
  }
}

// The small board over the counter that sells to people on the footpath.
function drawBoard(context, { width, height }) {
  context.fillStyle = '#e4d9bb';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#7c1a1c';
  context.lineWidth = 6;
  context.strokeRect(8, 8, width - 16, height - 16);
  const line = { x: width / 2, maxWidth: width - 50 };
  drawText(context, 'Chai & Bun Maska', { ...line, y: 44, size: 38, colour: '#7c1a1c' });
  drawText(context, 'चहा आणि बन मस्का', { ...line, y: 90, size: 34, colour: '#33241c' });
}

// Painted wall that is only a little uneven, for places that are kept clean.
function drawSmooth(context, { width, height }, random) {
  context.fillStyle = '#efefef';
  context.fillRect(0, 0, width, height);
  scatter(context, random, { width, height }, 500, (x, y) => {
    const tone = random() > 0.5 ? 255 : 170;
    context.fillStyle = `rgba(${tone}, ${tone}, ${tone}, 0.1)`;
    context.fillRect(x, y, 1 + random() * 3, 1 + random() * 6);
  });
}

// Where the buses go, in white on a blue sheet that the sun has bleached and rust has reached.
const ROUTES = [
  ['१७', 'म.न.पा.'],
  ['४२', 'शिवाजीनगर'],
  ['७६', 'डेक्कन'],
  ['१०८', 'स्वारगेट'],
  ['२०३', 'पुणे स्टेशन']
];

// The board with the routes of a bus stop.
function drawRoutes(context, { width, height }, random) {
  context.fillStyle = '#d5d6cf';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#3d5a72';
  context.fillRect(4, 4, width - 8, 20);
  const write = (text, x, y, size, colour, maxWidth) =>
    drawText(context, text, { x, y, size, maxWidth, colour });
  write('बस मार्ग', width / 2, 15, 15, '#e8e8e0', 100);
  ROUTES.forEach(([number, place], i) => {
    const y = 36 + i * 19;
    write(number, 22, y, 14, '#8a2f28', 30);
    write(place, 80, y, 13, '#2c3236', 80);
    context.fillStyle = 'rgba(60, 70, 76, 0.35)';
    context.fillRect(6, y + 9, width - 12, 1);
  });
  scatter(context, random, { width, height }, 40, (x, y) => {
    context.fillStyle = `rgba(120, 66, 34, ${random() * 0.45})`;
    const isAtEdge = random() > 0.3;
    context.fillRect(
      isAtEdge ? (x > width / 2 ? width - 4 : 0) : x,
      y,
      1 + random() * 4,
      2
    );
  });
  context.fillStyle = 'rgba(225, 222, 208, 0.22)';
  context.fillRect(0, 0, width, height);
}

// Old paper bills that were pasted over each other and half torn off, without words that can still be read.
function drawBills(context, { width, height }, random) {
  context.fillStyle = '#7f8a8c';
  context.fillRect(0, 0, width, height);
  const papers = ['#cfc7ae', '#b9b6a8', '#c9b98e', '#a9b3b4', '#d4cdbd'];
  for (let i = 0; i < 7; i++) {
    const [x, y] = [random() * 80, random() * 76];
    const [wide, high] = [34 + random() * 22, 40 + random() * 18];
    context.save();
    context.translate(x + wide / 2, y + high / 2);
    context.rotate((random() - 0.5) * 0.12);
    context.fillStyle = papers[i % papers.length];
    context.beginPath();
    context.moveTo(-wide / 2, -high / 2);
    context.lineTo(wide / 2, -high / 2 + random() * 6);
    context.lineTo(wide / 2 - random() * 10, high / 2 - random() * 12);
    context.lineTo(0, high / 2 - random() * 14);
    context.lineTo(-wide / 2 + random() * 6, high / 2);
    context.fill();
    context.fillStyle = 'rgba(52, 48, 44, 0.5)';
    for (let line = 0; line < 5; line++) {
      context.fillRect(
        -wide * 0.36,
        -high * 0.36 + line * 7,
        wide * (0.3 + random() * 0.4),
        2
      );
    }
    context.restore();
  }
}

// Polished tiles full of small dark and light grains. The colour comes from the stone below it.
function drawGranite(context, { width, height }, random) {
  context.fillStyle = '#dedede';
  context.fillRect(0, 0, width, height);
  scatter(context, random, { width, height }, 2600, (x, y) => {
    const tone = random() > 0.45 ? 95 : 255;
    context.fillStyle = `rgba(${tone}, ${tone}, ${tone}, ${0.1 + random() * 0.3})`;
    context.fillRect(x, y, 1 + random() * 2, 1 + random() * 2);
  });
  context.strokeStyle = 'rgba(50, 46, 42, 0.6)';
  for (const [x, y] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1]
  ]) {
    context.strokeRect((x * width) / 2, (y * height) / 2, width / 2, height / 2);
  }
}

// A board with six plates of food, without any words.
function drawFood(context, { width, height }, random) {
  context.fillStyle = '#5c2419';
  context.fillRect(0, 0, width, height);
  const round = (x, y, radius, colour) => {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  };
  const dishes = ['#c98a3c', '#e8dcc0', '#b5642a', '#d2a24e', '#8f4a22', '#d8bd84'];
  dishes.forEach((colour, i) => {
    const x = 48 + (i % 3) * 80;
    const y = 58 + Math.floor(i / 3) * 124;
    context.fillStyle = i % 2 === 0 ? '#ead9b4' : '#d9b98a';
    context.fillRect(x - 36, y - 46, 72, 106);
    round(x, y, 31, '#f0ece2');
    round(x, y, 28, '#d5d0c4');
    round(x - 4, y + 4, 19, colour);
    for (let spot = 0; spot < 34; spot++) {
      const angle = random() * Math.PI * 2;
      const away = random() * 15;
      const place = [x - 4 + Math.cos(angle) * away, y + 4 + Math.sin(angle) * away];
      round(...place, 0.6 + random(), random() > 0.5 ? '#6d3a17' : '#f0d9a0');
    }
    round(x + 14, y - 13, 9, '#efe8d8');
    round(x + 14, y - 13, 6.5, i % 2 === 0 ? '#5d8a3a' : '#c2521f');
    // The name of the dish, too small to read from the road.
    context.fillStyle = '#6a3a24';
    context.fillRect(x - 24, y + 40, 48, 4);
    context.fillRect(x - 14, y + 48, 28, 3);
  });
}

// Shelves full of bags and boxes with snacks and sweets, in plain colours.
function drawPackets(context, { width, height }, random) {
  context.fillStyle = '#d9cbb2';
  context.fillRect(0, 0, width, height);
  const rows = 5;
  const size = height / rows;
  const colours = ['#a8352b', '#d08a2e', '#3f7a4a', '#d9c25a', '#7a3a63', '#2f6a86'];
  for (let row = 0; row < rows; row++) {
    const top = row * size;
    context.fillStyle = '#a08a68';
    context.fillRect(0, top, width, size - 5);
    let x = 3;
    while (x < width - 16) {
      const wide = 15 + random() * 8;
      const high = 28 + random() * 13;
      const colour = colours[Math.floor(random() * colours.length)];
      const count = 1 + Math.floor(random() * 3);
      for (let i = 0; i < count && x < width - 16; i++) {
        const y = top + size - 5 - high;
        context.fillStyle = colour;
        context.fillRect(x, y, wide, high);
        context.fillStyle = 'rgba(245, 236, 214, 0.85)';
        context.fillRect(x + 3, y + high * 0.3, wide - 6, high * 0.28);
        context.fillStyle = 'rgba(30, 18, 12, 0.35)';
        context.fillRect(x + wide - 2, y, 2, high);
        context.fillStyle = 'rgba(255, 255, 255, 0.35)';
        context.fillRect(x, y, wide, 2);
        x += wide + 1;
      }
      x += 2;
    }
    context.fillStyle = '#f1e8d6';
    context.fillRect(0, top + size - 5, width, 5);
  }
}

// Trays of sweets behind the glass of a counter: squares and balls in rows, on two shelves.
function drawSweets(context, { width, height }, random) {
  context.fillStyle = '#efe6d4';
  context.fillRect(0, 0, width, height);
  const kinds = [
    '#e0b04a',
    '#e9dcc0',
    '#c4622a',
    '#8fae58',
    '#d98a9a',
    '#7a4320',
    '#e6c98a'
  ];
  for (let row = 0; row < 2; row++) {
    const top = row * 62 + 6;
    for (let tray = 0; tray < 8; tray++) {
      const x = tray * 32 + 2;
      context.fillStyle = '#9aa0a0';
      context.fillRect(x, top, 28, 48);
      const colour = kinds[Math.floor(random() * kinds.length)];
      const isRound = random() > 0.5;
      for (let i = 0; i < 20; i++) {
        const [left, y] = [x + 2 + (i % 4) * 6.4, top + 3 + Math.floor(i / 4) * 9];
        context.fillStyle = 'rgba(60, 36, 18, 0.5)';
        context.fillRect(left + 1, y + 1, 5.4, 7.6);
        context.fillStyle = colour;
        if (isRound) {
          context.beginPath();
          context.arc(left + 2.7, y + 3.6, 3, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillRect(left, y, 5.2, 6.8);
        }
        context.fillStyle = 'rgba(255, 255, 255, 0.35)';
        context.fillRect(left + 1, y + 1, 2, 1.5);
      }
    }
    context.fillStyle = '#c9c4b8';
    context.fillRect(0, top + 50, width, 5);
  }
  // Light from the street and the ceiling on the glass.
  context.fillStyle = 'rgba(255, 255, 255, 0.12)';
  for (const x of [30, 150]) context.fillRect(x, 0, 26, height);
}

// A framed picture of hills behind a temple tank.
function drawView(context, { width, height }) {
  context.fillStyle = '#3a2418';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#e4dcc6';
  context.fillRect(8, 8, width - 16, height - 16);
  const sky = context.createLinearGradient(0, 18, 0, height - 18);
  sky.addColorStop(0, '#8fb0b8');
  sky.addColorStop(1, '#e2c79a');
  context.fillStyle = sky;
  context.fillRect(20, 20, width - 40, height - 40);
  const hill = (points, colour) => {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(20, 86);
    for (const point of points) context.lineTo(...point);
    context.lineTo(width - 20, 86);
    context.fill();
  };
  hill(
    [
      [70, 50],
      [120, 72],
      [180, 42]
    ],
    '#6d8478'
  );
  hill(
    [
      [50, 74],
      [110, 60],
      [200, 76]
    ],
    '#4d6a52'
  );
  context.fillStyle = '#7f9a96';
  context.fillRect(20, 86, width - 40, height - 106);
}

const DRAWERS = {
  sign: drawSign,
  floor: drawFloor,
  planks: drawPlanks,
  paint: drawPaint,
  plaster: drawPlaster,
  shelf: drawShelf,
  menu: drawMenu,
  dishes: drawDishes,
  photoOne: (context, size) => drawPhoto(context, size, false),
  photoTwo: (context, size) => drawPhoto(context, size, true),
  clock: drawClock,
  board: drawBoard,
  smooth: drawSmooth,
  routes: drawRoutes,
  bills: drawBills,
  granite: drawGranite,
  food: drawFood,
  packets: drawPackets,
  sweets: drawSweets,
  view: drawView
};

// Paints all of it once.
export function createRoomPicture() {
  const random = createRandom(SEED);
  const map = createCanvasTexture(PICTURE.width, PICTURE.height, (context) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, PICTURE.width, PICTURE.height);
    for (const [name, draw] of Object.entries(DRAWERS)) {
      const { x, y, width, height } = PICTURES[name];
      context.save();
      context.beginPath();
      context.rect(x, y, width, height);
      context.clip();
      context.translate(x, y);
      draw(context, { width, height }, random);
      context.restore();
    }
  });
  map.anisotropy = 8;
  return map;
}
