import { createRandom } from '../../../shared/random.js';
import { SIGN_FONT } from '../../signwriting.js';
import { FONT } from './signAtlas.js';

// What is printed on the flex of the hoardings: five layouts as they hang over Pune, without any real advert, and the
// sun, dust and creases that every flex gets.

export const PICTURE = { width: 768, height: 432 };
const { width: WIDTH, height: HEIGHT } = PICTURE;
const MARGIN = 38;

// Fills a rectangle with colours from top to bottom, or from left to right. `stops` are [place, colour].
function fillBlend(context, { x, y, width, height, isAcross = false }, stops) {
  const blend = context.createLinearGradient(
    x,
    y,
    isAcross ? x + width : x,
    isAcross ? y : y + height
  );
  for (const [place, colour] of stops) blend.addColorStop(place, colour);
  context.fillStyle = blend;
  context.fillRect(x, y, width, height);
}

// One line of print. `isJoke` takes the heavy letters of the signwriter.
function print(
  context,
  text,
  { x, y, size, colour, maxWidth, align = 'left', isJoke = false, weight = 'bold' }
) {
  context.font = `${weight} ${size}px ${isJoke ? SIGN_FONT : FONT}`;
  context.textAlign = align;
  context.textBaseline = 'middle';
  context.fillStyle = colour;
  context.fillText(text, x, y, maxWidth);
}

// A tower with balconies, lit from the left. The builder's artist never draws the neighbours.
function drawTower(context, { x, width, top, front, side }, random) {
  const bottom = HEIGHT;
  const depth = width * 0.42;
  fillBlend(context, { x, y: top, width, height: bottom - top }, [
    [0, front],
    [1, '#b8a58c']
  ]);
  context.fillStyle = side;
  context.beginPath();
  context.moveTo(x + width, top);
  context.lineTo(x + width + depth, top + depth * 0.34);
  context.lineTo(x + width + depth, bottom);
  context.lineTo(x + width, bottom);
  context.fill();
  const columns = 3;
  const cell = width / columns;
  for (let y = top + 12; y < bottom; y += 17) {
    for (let column = 0; column < columns; column++) {
      context.fillStyle = random() < 0.25 ? '#e9c98a' : '#4b5a68';
      context.fillRect(x + column * cell + 4, y, cell - 8, 9);
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.fillRect(x + column * cell + 2, y + 9, cell - 4, 3);
    }
    context.fillStyle = 'rgba(20,26,34,0.45)';
    context.fillRect(x + width + depth * 0.2, y + 5, depth * 0.55, 8);
  }
}

// Flats for sale: towers in evening light, the offer beside them and the small print below.
function drawBuilder(context, [offer, truth, joke]) {
  const random = createRandom(29);
  fillBlend(context, { x: 0, y: 0, width: WIDTH, height: HEIGHT }, [
    [0, '#5f7f9b'],
    [0.55, '#c9c2b0'],
    [0.85, '#e0bd8f'],
    [1, '#a98f6e']
  ]);
  drawTower(
    context,
    { x: 700, width: 62, top: 150, front: '#c9bda9', side: '#7d7468' },
    random
  );
  drawTower(
    context,
    { x: 500, width: 74, top: 92, front: '#d9cfbd', side: '#847a6d' },
    random
  );
  drawTower(
    context,
    { x: 596, width: 86, top: 34, front: '#e6dccb', side: '#8d8375' },
    random
  );
  // Trees that will never be planted.
  for (let i = 0; i < 46; i++) {
    context.fillStyle = ['#3f5a35', '#4e6b3d', '#34502f'][i % 3];
    context.beginPath();
    context.ellipse(470 + i * 7, 386 - random() * 10, 15, 11 + random() * 9, 0, 0, 7);
    context.fill();
  }
  fillBlend(context, { x: 0, y: 0, width: 560, height: HEIGHT, isAcross: true }, [
    [0, 'rgba(38,28,24,0.94)'],
    [0.72, 'rgba(38,28,24,0.8)'],
    [1, 'rgba(38,28,24,0)']
  ]);
  const left = { x: MARGIN, maxWidth: 440 };
  print(context, offer, { ...left, y: 84, size: 52, colour: '#f1e6cf' });
  context.fillStyle = '#b8924c';
  context.fillRect(MARGIN, 128, 120, 4);
  print(context, truth, { ...left, y: 176, size: 38, colour: '#d9cdb6', weight: '' });
  print(context, joke, { ...left, y: 272, size: 104, colour: '#e3bd6c', isJoke: true });
  context.fillStyle = '#e9e2d3';
  context.fillRect(0, 384, WIDTH, 48);
  print(context, '* चित्रातील झाडे, पाणी आणि रस्ता काल्पनिक आहेत', {
    x: MARGIN,
    y: 409,
    size: 23,
    maxWidth: WIDTH - 2 * MARGIN,
    colour: '#4a3f36',
    weight: ''
  });
}

// A notice as societies and offices print it: a band, black letters, one red line, and nobody to complain to.
function drawNotice(context, [rule, more, joke], { band, paper }) {
  context.fillStyle = paper;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = band;
  context.lineWidth = 5;
  context.strokeRect(17, 17, WIDTH - 34, HEIGHT - 34);
  context.fillStyle = band;
  context.fillRect(17, 17, WIDTH - 34, 66);
  const middle = { x: WIDTH / 2, align: 'center', maxWidth: WIDTH - 2 * MARGIN };
  print(context, 'जाहीर सूचना', { ...middle, y: 52, size: 42, colour: '#f3ede0' });
  print(context, rule, { ...middle, y: 134, size: 54, colour: '#26221f' });
  print(context, more, { ...middle, y: 206, size: 50, colour: '#26221f' });
  print(context, joke, {
    ...middle,
    y: 296,
    size: 86,
    maxWidth: 650,
    colour: '#97241c',
    isJoke: true
  });
  print(context, '- आज्ञेवरून', {
    x: WIDTH - MARGIN - 10,
    y: 376,
    size: 32,
    align: 'right',
    maxWidth: 260,
    colour: '#26221f'
  });
}

// A helmet with a visor, seen from the side.
function drawHelmet(context, x, y, size) {
  context.save();
  context.translate(x, y);
  context.scale(size, size);
  const shell = context.createRadialGradient(-0.35, -0.5, 0.05, 0, 0, 1.25);
  shell.addColorStop(0, '#e9e4da');
  shell.addColorStop(0.25, '#b9402f');
  shell.addColorStop(1, '#4c130e');
  context.fillStyle = shell;
  context.beginPath();
  context.moveTo(-0.72, 0.78);
  context.bezierCurveTo(-1.25, 0.1, -1, -1, 0.05, -1);
  context.bezierCurveTo(0.8, -1, 1.02, -0.4, 0.98, 0.1);
  context.lineTo(0.95, 0.62);
  context.quadraticCurveTo(0.9, 0.86, 0.6, 0.86);
  context.closePath();
  context.fill();
  const visor = context.createLinearGradient(0, -0.4, 0.2, 0.4);
  visor.addColorStop(0, '#8fa3ad');
  visor.addColorStop(0.35, '#2c363d');
  visor.addColorStop(1, '#12171a');
  context.fillStyle = visor;
  context.beginPath();
  context.moveTo(0.02, -0.42);
  context.quadraticCurveTo(0.6, -0.5, 0.96, -0.32);
  context.quadraticCurveTo(1.05, 0.05, 0.99, 0.3);
  context.quadraticCurveTo(0.5, 0.36, 0.1, 0.24);
  context.closePath();
  context.fill();
  context.strokeStyle = '#1b1312';
  context.lineWidth = 0.04;
  context.stroke();
  context.restore();
}

// A signal whose red lamp is lit.
function drawSignalHead(context, x, y, size) {
  context.fillStyle = '#17191a';
  context.beginPath();
  context.roundRect(x - size * 0.42, y - size, size * 0.84, size * 2, size * 0.12);
  context.fill();
  ['#f0402c', '#4b3a14', '#17341f'].forEach((colour, i) => {
    const lampY = y + (i - 1) * size * 0.62;
    const lamp = context.createRadialGradient(x, lampY, 2, x, lampY, size * 0.27);
    lamp.addColorStop(0, i === 0 ? '#ffb19a' : colour);
    lamp.addColorStop(0.6, colour);
    lamp.addColorStop(1, i === 0 ? '#8c1a10' : '#0f1011');
    context.fillStyle = lamp;
    context.beginPath();
    context.arc(x, lampY, size * 0.26, 0, 7);
    context.fill();
  });
}

// Advice for drivers, in the public interest: a picture on the left and the lines beside it.
function drawAdvice(context, [rule, more, joke], { picture }) {
  fillBlend(context, { x: 0, y: 0, width: WIDTH, height: HEIGHT }, [
    [0, '#23405c'],
    [1, '#142637']
  ]);
  fillBlend(context, { x: 0, y: 0, width: 262, height: HEIGHT }, [
    [0, '#ddd8cc'],
    [1, '#a9a69d']
  ]);
  if (picture === 'helmet') drawHelmet(context, 128, 196, 92);
  else drawSignalHead(context, 131, 194, 142);
  const left = { x: 296, maxWidth: WIDTH - 296 - MARGIN };
  print(context, rule, { ...left, y: 84, size: 58, colour: '#efeae0' });
  print(context, more, { ...left, y: 162, size: 48, colour: '#c3ccd2', weight: '' });
  print(context, joke, { ...left, y: 258, size: 92, colour: '#e0b23f', isJoke: true });
  context.fillStyle = '#c79a2c';
  context.fillRect(0, 376, WIDTH, 56);
  print(context, 'रस्ता सुरक्षा  |  जनहितार्थ जारी', {
    x: WIDTH / 2,
    y: 405,
    size: 30,
    align: 'center',
    maxWidth: WIDTH - 2 * MARGIN,
    colour: '#1d1a14'
  });
}

// A marriage bureau looks for a bride. Nobody has dared to print the photo.
function drawMarriage(context, [wanted, fact, joke]) {
  fillBlend(context, { x: 0, y: 0, width: WIDTH, height: HEIGHT }, [
    [0, '#ead9b4'],
    [1, '#d9bf8c']
  ]);
  fillBlend(context, { x: 0, y: 0, width: 258, height: HEIGHT }, [
    [0, '#7d1f2a'],
    [1, '#51131c']
  ]);
  context.fillStyle = '#b98d3e';
  context.fillRect(258, 0, 7, HEIGHT);
  // The place for the photo, with a grey head and shoulders in it.
  context.fillStyle = '#c9a65a';
  context.fillRect(42, 38, 174, 220);
  fillBlend(context, { x: 50, y: 46, width: 158, height: 204 }, [
    [0, '#d5d2ca'],
    [1, '#aeaba3']
  ]);
  context.save();
  context.beginPath();
  context.rect(50, 46, 158, 204);
  context.clip();
  context.fillStyle = '#85827b';
  context.beginPath();
  context.ellipse(129, 128, 34, 42, 0, 0, 7);
  context.ellipse(129, 252, 70, 72, 0, 0, 7);
  context.fill();
  context.restore();
  const caption = { x: 129, align: 'center', maxWidth: 220, colour: '#ecd9ae' };
  print(context, 'फोटो भेटल्यावर', { ...caption, y: 296, size: 31 });
  print(context, 'दाखवला जाईल', { ...caption, y: 338, size: 31 });
  const right = { x: 296, maxWidth: WIDTH - 296 - MARGIN };
  print(context, wanted, { ...right, y: 82, size: 78, colour: '#7d1f2a' });
  print(context, fact, { ...right, y: 176, size: 50, colour: '#33251a' });
  print(context, joke, { ...right, y: 272, size: 92, colour: '#7d1f2a', isJoke: true });
  context.fillStyle = '#3a2a20';
  context.fillRect(0, 384, WIDTH, 48);
  print(context, 'दुपारी १ ते ४ फोन करू नये. मुलगा झोपलेला असतो.', {
    x: WIDTH / 2,
    y: 409,
    size: 28,
    align: 'center',
    maxWidth: WIDTH - 2 * MARGIN,
    colour: '#ecdfc4'
  });
}

// A road into the hills at dusk, for whoever is in a hurry.
function drawRoad(context, [question, more, joke]) {
  fillBlend(context, { x: 0, y: 0, width: WIDTH, height: 250 }, [
    [0, '#34475c'],
    [0.7, '#b58f73'],
    [1, '#dcb07c']
  ]);
  ['#6b6a70', '#4c4f55'].forEach((colour, i) => {
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, 262);
    for (let x = 0; x <= WIDTH; x += 16) {
      const ridge = Math.sin(x * 0.011 + i * 2) * 24 + Math.sin(x * 0.031 + i) * 9;
      context.lineTo(x, 204 + i * 26 - ridge);
    }
    context.lineTo(WIDTH, 262);
    context.fill();
  });
  fillBlend(context, { x: 0, y: 250, width: WIDTH, height: 182 }, [
    [0, '#57543f'],
    [1, '#35352a']
  ]);
  const shape = (colour, points) => {
    context.fillStyle = colour;
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
    context.fill();
  };
  shape('#2f3134', [
    [590, 250],
    [602, 250],
    [768, 400],
    [768, 432],
    [360, 432]
  ]);
  for (const [top, bottom] of [
    [262, 276],
    [292, 318],
    [346, 400]
  ]) {
    const middle = (y) => 596 - (y - 250) * 0.12;
    const half = (y) => (y - 250) * 0.03 + 0.6;
    shape('#d9d3c0', [
      [middle(top) - half(top), top],
      [middle(top) + half(top), top],
      [middle(bottom) + half(bottom), bottom],
      [middle(bottom) - half(bottom), bottom]
    ]);
  }
  fillBlend(context, { x: 0, y: 0, width: 620, height: HEIGHT, isAcross: true }, [
    [0, 'rgba(22,26,32,0.82)'],
    [0.6, 'rgba(22,26,32,0.6)'],
    [1, 'rgba(22,26,32,0)']
  ]);
  const left = { x: MARGIN, maxWidth: 500 };
  print(context, question, { ...left, y: 92, size: 58, colour: '#f0e9db' });
  print(context, more, { ...left, y: 182, size: 58, colour: '#f0e9db' });
  print(context, joke, { ...left, y: 296, size: 108, colour: '#e6b765', isJoke: true });
}

const LAYOUTS = {
  builder: drawBuilder,
  notice: drawNotice,
  advice: drawAdvice,
  marriage: drawMarriage,
  road: drawRoad
};

// What a year of sun, rain and dust does to a flex, and the creases where it is tied to its frame.
function drawWear(context, random) {
  context.fillStyle = 'rgba(214,206,190,0.13)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  fillBlend(context, { x: 0, y: 0, width: WIDTH, height: HEIGHT }, [
    [0, 'rgba(255,248,232,0.16)'],
    [0.4, 'rgba(255,248,232,0)'],
    [0.75, 'rgba(84,66,46,0)'],
    [1, 'rgba(84,66,46,0.34)']
  ]);
  // Seams between the printed strips.
  for (const x of [WIDTH / 3, (2 * WIDTH) / 3]) {
    context.fillStyle = 'rgba(0,0,0,0.16)';
    context.fillRect(x, 0, 1.5, HEIGHT);
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(x + 1.5, 0, 1.5, HEIGHT);
  }
  // Water that ran down from the frame.
  for (let i = 0; i < 26; i++) {
    const length = 40 + random() * 190;
    fillBlend(
      context,
      { x: random() * WIDTH, y: 0, width: 2 + random() * 7, height: length },
      [
        [0, 'rgba(70,54,38,0.2)'],
        [1, 'rgba(70,54,38,0)']
      ]
    );
  }
  // Creases pull towards the ropes, each a soft dark and a light side.
  for (let i = 0; i < 12; i++) {
    const isTop = i % 2 === 0;
    const x = (0.04 + random() * 0.92) * WIDTH;
    const y = isTop ? 0 : HEIGHT;
    const length = (26 + random() * 44) * (isTop ? 1 : -1);
    const lean = (random() - 0.5) * 36;
    [
      ['rgba(0,0,0,0.07)', 0],
      ['rgba(255,255,255,0.08)', 5]
    ].forEach(([colour, shift]) => {
      context.fillStyle = colour;
      context.beginPath();
      context.moveTo(x + shift, y);
      context.quadraticCurveTo(x + shift + 7, y + length / 2, x + lean, y + length);
      context.quadraticCurveTo(x + shift - 2, y + length / 2, x + shift - 5, y);
      context.fill();
    });
  }
}

// One hoarding on the flex: `design` names its layout, `lines` are the three lines of its pati.
export function drawBillboard(context, billboard) {
  const { design, lines, distance } = billboard;
  LAYOUTS[design](context, lines, billboard);
  drawWear(context, createRandom(distance));
}
