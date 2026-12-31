import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { patientPause } from '../../patientPause.js';
import { BOARD_DESIGNS } from './boardDesigns.js';
import { drawBoardIcon } from './boardIcons.js';
import { FONT } from './signAtlas.js';

const SEED = 1987;
export const BOARD_PICTURE = { width: 640, height: 160, columns: 3 };
const { width: WIDTH, height: HEIGHT, columns: COLUMNS } = BOARD_PICTURE;
const ROWS = Math.ceil(BOARD_DESIGNS.length / COLUMNS);
const ICON_ROOM = 132;
const STRIP_HEIGHT = 30;
// Every device has some of these. Marathi letters come from FONT.
const LETTERINGS = [
  `Impact, "Arial Narrow", "sans-serif-condensed", ${FONT}`,
  `bold Georgia, "Noto Serif", ${FONT}`,
  `"Arial Black", "sans-serif-black", ${FONT}`,
  `italic bold "Trebuchet MS", ${FONT}`
].map((font) => {
  const [, style = '', family] = font.match(/^((?:italic |bold )*)(.*)$/);
  return { style, family };
});
const ACCENTS = ['#f0a818', '#d9481c', '#1f86b8', '#6f9f1f', '#c81f58', '#6a3a9c'];
// Words that are painted in red wherever they come first.
const LOUD_WORDS = ['Urgent', 'अर्जंट'];
const WOOD = ['#5d3a22', '#6e4629', '#4c2f1c'];

const toChannels = (colour) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));

function getBrightness(colour) {
  const [red, green, blue] = toChannels(colour);
  return (red * 0.3 + green * 0.59 + blue * 0.11) / 255;
}

// A colour moved towards black for a negative `amount`, or towards white for a positive one.
function shade(colour, amount) {
  const goal = amount < 0 ? 0 : 255;
  const mixed = toChannels(colour).map((value) =>
    Math.round(value + (goal - value) * Math.abs(amount))
  );
  return `rgb(${mixed.join(',')})`;
}

// The darker and the paler one of the two colours of a board.
function sortColours({ colour, textColour }) {
  const isDark = getBrightness(colour) < getBrightness(textColour);
  return isDark ? { dark: colour, pale: textColour } : { dark: textColour, pale: colour };
}

// How each kind of board draws its letters, around the middle of a text of `size` pixels.
const LETTER_STYLES = {
  flex(context, text, size, { fill, edge }) {
    context.lineWidth = size * 0.16;
    context.strokeStyle = edge;
    context.strokeText(text, 0, 0);
    context.fillStyle = fill;
    context.fillText(text, 0, 0);
  },
  raised(context, text, size, { fill, edge }) {
    context.save();
    context.shadowColor = 'rgba(0,0,0,0.7)';
    context.shadowBlur = 5;
    context.shadowOffsetX = 4;
    context.shadowOffsetY = 6;
    context.fillStyle = edge;
    context.fillText(text, 1.5, 2);
    context.restore();
    context.fillStyle = edge;
    context.fillText(text, 0.8, 1.2);
    // Light on their upper edge.
    context.fillStyle = 'rgba(255,255,255,0.6)';
    context.fillText(text, -1.2, -1.4);
    context.fillStyle = fill;
    context.fillText(text, 0, 0);
  },
  lit(context, text, size, { fill }) {
    context.fillStyle = fill;
    context.fillText(text, 0, 0);
  },
  painted(context, text, size, { fill, edge, drop }) {
    context.fillStyle = drop;
    for (let step = 6; step > 0; step--) context.fillText(text, step, step);
    context.lineWidth = size * 0.09;
    context.strokeStyle = edge;
    context.strokeText(text, 0, 0);
    context.fillStyle = fill;
    context.fillText(text, 0, 0);
  }
};

// Writes a text as large as fits into a space around x and y, a little taller than wide if there is
// room for that.
function writeText(context, text, space, { style, family }, draw) {
  const { x, y, width, height, isMarathi } = space;
  // Plain Marathi letters are too thin to read from the road.
  const weight = isMarathi && !style.includes('bold') ? 'bold ' : style;
  context.save();
  context.font = `${weight}100px ${family}`;
  // Marathi has signs above and below its letters.
  const tallest = height / (isMarathi ? 1.12 : 0.82);
  const size = Math.min(tallest, (width / context.measureText(text).width) * 100);
  context.font = `${weight}${Math.round(size)}px ${family}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.translate(x, y + (isMarathi ? size * 0.04 : size * 0.03));
  context.scale(1, Math.min(1.35, tallest / size));
  draw(context, text, size);
  const [first] = text.split(' ');
  if (LOUD_WORDS.includes(first)) {
    // Over the same word, which starts where the whole line does.
    const start = -context.measureText(text).width / 2;
    context.textAlign = 'left';
    context.translate(start, 0);
    draw(context, first, size, { isLoud: true });
  }
  context.restore();
}

// Fills a cell from its top to its bottom, or from left to right.
function fillGradient(context, stops, { isAcross = false } = {}) {
  const gradient = context.createLinearGradient(
    0,
    0,
    isAcross ? WIDTH : 0,
    isAcross ? 0 : HEIGHT
  );
  stops.forEach((colour, i) => gradient.addColorStop(i / (stops.length - 1), colour));
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawDots(context, colour, radius, places) {
  context.fillStyle = colour;
  for (const [x, y] of places) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

// The same distance from all four corners.
const getCorners = (inset) => [
  [inset, inset],
  [WIDTH - inset, inset],
  [inset, HEIGHT - inset],
  [WIDTH - inset, HEIGHT - inset]
];

// Bolts with a bit of light on their upper edge.
function drawBolts(context, places) {
  drawDots(
    context,
    'rgba(0,0,0,0.5)',
    5,
    places.map(([x, y]) => [x + 1, y + 2])
  );
  drawDots(context, '#8f9596', 4.2, places);
  drawDots(
    context,
    '#e4e6e4',
    1.8,
    places.map(([x, y]) => [x - 1, y - 1])
  );
}

// What lies under the letters, for each kind of board. Each returns the colours of the letters, and
// of the plate behind the picture.
const GROUNDS = {
  flex(context, design, random) {
    const { colour, index } = design;
    const { dark } = sortColours(design);
    const accent = ACCENTS[index % ACCENTS.length];
    const isDark = getBrightness(colour) < 0.5;
    fillGradient(
      context,
      [shade(colour, isDark ? -0.25 : 0.25), colour, shade(colour, 0.2)],
      {
        isAcross: true
      }
    );
    // A swoosh of a second colour, as every printer of flex has it.
    context.fillStyle = accent;
    context.beginPath();
    context.moveTo(0, HEIGHT);
    context.lineTo(0, HEIGHT * (0.5 + random() * 0.3));
    context.bezierCurveTo(
      WIDTH * 0.3,
      HEIGHT * 1.1,
      WIDTH * 0.7,
      HEIGHT * 0.5,
      WIDTH,
      HEIGHT * 0.6
    );
    context.lineTo(WIDTH, HEIGHT);
    context.fill();
    if (isDark) return { fill: '#fff8dc', edge: shade(dark, -0.55), plate: '#fff6df' };
    return { fill: dark, edge: '#fffdf2', plate: '#ffffff' };
  },
  raised(context, design, random) {
    const { index } = design;
    const { dark, pale } = sortColours(design);
    const isWood = index % 2 === 0;
    fillGradient(context, isWood ? WOOD : ['#c9cccb', '#a4a9aa', '#b9bdbc']);
    for (let i = 0; i < 90; i++) {
      const light = random() < 0.5;
      context.fillStyle = light ? 'rgba(255,240,220,0.06)' : 'rgba(20,10,0,0.1)';
      const start = random() * WIDTH * 0.6;
      context.fillRect(
        start,
        random() * HEIGHT,
        120 + random() * WIDTH,
        1 + random() * 1.5
      );
    }
    if (isWood) {
      // The joints between three planks.
      context.fillStyle = 'rgba(15,8,4,0.7)';
      for (const share of [1 / 3, 2 / 3]) context.fillRect(0, HEIGHT * share, WIDTH, 2);
    }
    drawBolts(context, getCorners(13));
    if (isWood) return { fill: '#f1d694', edge: '#7d5a1e', plate: shade(pale, 0.4) };
    return { fill: dark, edge: shade(dark, -0.55), plate: '#f2f1ea' };
  },
  lit(context, design) {
    const { colour, textColour } = design;
    fillGradient(context, [
      shade(colour, -0.12),
      shade(colour, 0.1),
      shade(colour, -0.12)
    ]);
    // The tubes inside shine through in the middle.
    const glow = context.createRadialGradient(
      WIDTH / 2,
      HEIGHT / 2,
      10,
      WIDTH / 2,
      HEIGHT / 2,
      WIDTH / 2
    );
    glow.addColorStop(0, 'rgba(255,250,225,0.3)');
    glow.addColorStop(1, 'rgba(255,250,225,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    return { fill: textColour, edge: textColour, plate: '#fffaf0' };
  },
  painted(context, design, random) {
    const { colour, textColour, index } = design;
    fillGradient(context, [colour, shade(colour, -0.1)]);
    // Strokes of a wide brush.
    for (let i = 0; i < 40; i++) {
      context.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
      context.fillRect(random() * WIDTH * 0.7, random() * HEIGHT, 80 + random() * 300, 5);
    }
    const isDark = getBrightness(colour) < 0.5;
    const second = isDark ? '#f3c43a' : ACCENTS[(index + 1) % ACCENTS.length];
    context.strokeStyle = second;
    context.lineWidth = 4;
    context.strokeRect(9, 9, WIDTH - 18, HEIGHT - 18);
    context.lineWidth = 1.5;
    context.strokeRect(15, 15, WIDTH - 30, HEIGHT - 30);
    return {
      fill: textColour,
      edge: isDark ? shade(colour, -0.6) : '#fffaf0',
      drop: isDark ? shade(second, -0.15) : shade(textColour, 0.45),
      plate: isDark ? '#f7e9c4' : '#fffaf0'
    };
  }
};

// The plate and the picture of what is sold.
function drawPicture(context, { icon, kind }, x, y, size, plate) {
  context.fillStyle = 'rgba(0,0,0,0.28)';
  context.beginPath();
  if (kind === 'lit')
    context.roundRect(x - size / 2 + 2, y - size / 2 + 3, size, size, 10);
  else context.arc(x + 2, y + 3, size / 2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = plate;
  context.beginPath();
  if (kind === 'lit') context.roundRect(x - size / 2, y - size / 2, size, size, 10);
  else context.arc(x, y, size / 2, 0, Math.PI * 2);
  context.fill();
  drawBoardIcon(context, icon, x, y, size * 0.74);
}

// The metal around a lit box, with a bolt in each corner.
function drawMetalFrame(context) {
  const metal = context.createLinearGradient(0, 0, 0, HEIGHT);
  ['#d5d8d8', '#7f8586', '#b4b8b8', '#595e60'].forEach((colour, i) =>
    metal.addColorStop(i / 3, colour)
  );
  context.strokeStyle = metal;
  context.lineWidth = 10;
  context.strokeRect(5, 5, WIDTH - 10, HEIGHT - 10);
  context.strokeStyle = 'rgba(0,0,0,0.45)';
  context.lineWidth = 2;
  context.strokeRect(11, 11, WIDTH - 22, HEIGHT - 22);
  drawBolts(context, [...getCorners(6), [WIDTH / 2, 6], [WIDTH / 2, HEIGHT - 6]]);
}

// Folds in the flex, and the eyelets that it is tied up with.
function drawCreases(context, random) {
  for (let i = 0; i < 5; i++) {
    const x = random() * WIDTH;
    const lean = (random() - 0.5) * 90;
    for (const [shift, colour] of [
      [0, 'rgba(0,0,0,0.13)'],
      [3, 'rgba(255,255,255,0.17)']
    ]) {
      context.strokeStyle = colour;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + shift, 0);
      context.quadraticCurveTo(x + lean, HEIGHT / 2, x + lean / 2 + shift, HEIGHT);
      context.stroke();
    }
  }
  drawDots(context, '#c5c8c6', 4, getCorners(8));
  drawDots(context, '#2a2a2a', 2, getCorners(8));
}

// Rust that starts at the edges of a sheet of tin.
function drawRust(context, random) {
  for (let i = 0; i < 26; i++) {
    const isSide = random() < 0.4;
    const x = isSide ? (random() < 0.5 ? 0 : WIDTH) : random() * WIDTH;
    const y = isSide ? random() * HEIGHT : random() < 0.3 ? 0 : HEIGHT;
    context.fillStyle = `rgba(112,58,26,${0.25 + random() * 0.4})`;
    context.beginPath();
    context.ellipse(x, y, 3 + random() * 13, 2 + random() * 6, 0, 0, Math.PI * 2);
    context.fill();
  }
}

// Some years of sun, and the dust of the road along the bottom.
function drawAge(context) {
  context.fillStyle = 'rgba(214,200,170,0.07)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const dust = context.createLinearGradient(0, HEIGHT * 0.78, 0, HEIGHT);
  dust.addColorStop(0, 'rgba(122,98,68,0)');
  dust.addColorStop(1, 'rgba(112,88,60,0.45)');
  context.fillStyle = dust;
  context.fillRect(0, HEIGHT * 0.78, WIDTH, HEIGHT * 0.22);
}

// Draws one board into a cell that starts at the origin.
function drawBoard(context, design) {
  const { name, marathi, kind, iconPlace, isMarathiFirst, lettering, smallText } = design;
  const random = createRandom(SEED + design.index);
  const colours = GROUNDS[kind](context, design, random);
  const isFlex = kind === 'flex';
  const margin = isFlex ? 8 : 18;
  const top = margin;
  const bottom = HEIGHT - (isFlex ? STRIP_HEIGHT + 3 : margin);
  const height = bottom - top;

  if (isFlex) {
    context.fillStyle = shade(sortColours(design).dark, -0.45);
    context.fillRect(0, HEIGHT - STRIP_HEIGHT, WIDTH, STRIP_HEIGHT);
    const strip = {
      x: WIDTH / 2,
      y: HEIGHT - STRIP_HEIGHT / 2,
      width: WIDTH - 60,
      height: 26
    };
    const isMarathi = /[\u0900-\u097f]/.test(smallText);
    writeText(
      context,
      smallText,
      { ...strip, isMarathi },
      { style: 'bold ', family: FONT },
      (...text) => LETTER_STYLES.lit(...text, { fill: '#ffe58a' })
    );
  }

  const hasLeft = ['left', 'both'].includes(iconPlace);
  const hasRight = ['right', 'both'].includes(iconPlace);
  const pictureSize = Math.min(height + 2, 118);
  const middle = (top + bottom) / 2;
  const iconX = margin + ICON_ROOM / 2;
  if (hasLeft) drawPicture(context, design, iconX, middle, pictureSize, colours.plate);
  if (hasRight)
    drawPicture(context, design, WIDTH - iconX, middle, pictureSize, colours.plate);

  const left = margin + (hasLeft ? ICON_ROOM : 6);
  const right = WIDTH - margin - (hasRight ? ICON_ROOM : 6);
  const space = { x: (left + right) / 2, width: right - left - 12 };
  const isPaleGround = getBrightness(design.colour) > 0.5 && kind !== 'raised';
  const lines = isMarathiFirst ? [marathi, name] : [name, marathi];
  // The first line gets most of the room.
  const share = 0.6;
  const heights = [height * share - 4, height * (1 - share) - 6];
  const middles = [top + (height * share) / 2, top + height * (share + (1 - share) / 2)];
  lines.forEach((text, i) => {
    const place = {
      ...space,
      y: middles[i],
      height: heights[i],
      isMarathi: text === marathi
    };
    writeText(
      context,
      text,
      place,
      LETTERINGS[lettering],
      (target, words, size, { isLoud = false } = {}) =>
        LETTER_STYLES[kind](
          target,
          words,
          size,
          isLoud ? { ...colours, fill: isPaleGround ? '#c4181c' : '#ff6a45' } : colours
        )
    );
  });

  if (kind === 'flex') drawCreases(context, random);
  if (kind === 'painted') drawRust(context, random);
  drawAge(context);
  if (kind === 'lit') drawMetalFrame(context);
}

function drawRow(context, row) {
  for (const design of BOARD_DESIGNS.slice(row * COLUMNS, (row + 1) * COLUMNS)) {
    context.save();
    context.translate((design.index % COLUMNS) * WIDTH, row * HEIGHT);
    context.beginPath();
    context.rect(0, 0, WIDTH, HEIGHT);
    context.clip();
    drawBoard(context, design);
    context.restore();
  }
}

let pictures = null;

// Starts the texture and calls `draw` with its canvas.
function startPictures(draw) {
  pictures = createCanvasTexture(WIDTH * COLUMNS, HEIGHT * ROWS, draw);
  pictures.anisotropy = 8;
}

// Draws all boards in small steps, so that the page does not freeze.
export async function prepareBoardPictures() {
  if (pictures) return;
  let context = null;
  startPictures((created) => (context = created));
  for (let row = 0; row < ROWS; row++) {
    drawRow(context, row);
    await patientPause();
  }
}

// The boards of all ordinary shops in one texture, which every road shares.
export function getBoardPictures() {
  if (!pictures) {
    startPictures((context) => {
      for (let row = 0; row < ROWS; row++) drawRow(context, row);
    });
  }
  return pictures;
}

// Where the picture of a design is on the texture. `across` and `up` go from 0 to 1 over the board,
// and stay clear of the pictures next to it.
export function findOnBoards({ index }, across, up) {
  const inset = (value, size) => (value * (size - 3) + 1.5) / size;
  return [
    ((index % COLUMNS) + inset(across, WIDTH)) / COLUMNS,
    1 - (Math.floor(index / COLUMNS) + 1 - inset(up, HEIGHT)) / ROWS
  ];
}
