import { createCanvasTexture } from '../../canvasTexture.js';
import { drawText } from '../street/signAtlas.js';
import { BUS } from './busShape.js';

// All measurements in this file are in centimetres, as if painting the real bus.
const SHOULDER = BUS.shoulder * 100;
const BOTTOM = BUS.bottom * 100;
const HEIGHT = SHOULDER - BOTTOM;
const SIDE_FROM = BUS.side.from * 100;
const SIDE_LENGTH = (BUS.side.to - BUS.side.from) * 100;
const END_WIDTH = BUS.halfWidth * 200;

const TEXTURE_WIDTH = 1536;
const SIDE_SCALE = TEXTURE_WIDTH / SIDE_LENGTH;
const END_SCALE = 2.4;
const TEXTURE_HEIGHT = Math.ceil(HEIGHT * (2 * SIDE_SCALE + END_SCALE));

const COLOUR = {
  green: '#4fa52b',
  darkGreen: '#2c8a45',
  paleGreen: '#b9cf4a',
  black: '#17191b',
  frame: '#2b2e30',
  stripe: '#e08a1e',
  red: '#b3231d',
  yellow: '#efb21c',
  white: '#eef0ea',
  lamp: '#e9edee',
  pole: '#8fbf3a',
  seat: '#48525a'
};
// The same green as the painted panels, for the rest of the bodywork.
export const BUS_GREEN = COLOUR.green;

// Where each panel lies in the texture, in pixels.
const PANELS = {
  left: { x: 0, y: 0, scale: SIDE_SCALE, width: SIDE_LENGTH },
  right: { x: 0, y: HEIGHT * SIDE_SCALE, scale: SIDE_SCALE, width: SIDE_LENGTH },
  front: { x: 0, y: 2 * HEIGHT * SIDE_SCALE, scale: END_SCALE, width: END_WIDTH },
  rear: {
    x: END_WIDTH * END_SCALE,
    y: 2 * HEIGHT * SIDE_SCALE,
    scale: END_SCALE,
    width: END_WIDTH
  }
};

// Texture position of a point on a panel. `across` goes from 0 on the left to 1 on the right, as
// seen by somebody looking at the panel, and `y` is the height in metres.
export function getPaintPosition(name, across, y) {
  const { x, y: top, scale, width } = PANELS[name];
  const down = (SHOULDER - y * 100) * scale;
  return [
    (x + across * width * scale) / TEXTURE_WIDTH,
    1 - (top + down) / TEXTURE_HEIGHT
  ];
}

// Distance from the top of a panel to `height` above the road.
const down = (height) => SHOULDER - height;

// A rectangle between two heights, with round corners.
function fillArea(context, { left, right, bottom, top, colour, radius = 0 }) {
  context.fillStyle = colour;
  context.beginPath();
  context.roundRect(left, down(top), right - left, top - bottom, radius);
  context.fill();
}

function fillCircle(context, x, height, radius, colour) {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, down(height), radius, 0, Math.PI * 2);
  context.fill();
}

function strokeLine(context, points, width, colour) {
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.beginPath();
  points.forEach(([x, height], i) =>
    i === 0 ? context.moveTo(x, down(height)) : context.lineTo(x, down(height))
  );
  context.stroke();
}

function writeText(context, text, { x, height, size, maxWidth, colour }) {
  drawText(context, text, { x, y: down(height), size, maxWidth, colour });
}

// Dark glass that gets lighter towards the top, where it reflects the sky.
function fillGlass(context, { left, right, bottom, top, radius = 3 }) {
  const glass = context.createLinearGradient(0, down(top), 0, down(bottom));
  glass.addColorStop(0, '#5d6d73');
  glass.addColorStop(0.45, '#37434a');
  glass.addColorStop(1, '#20282c');
  fillArea(context, { left, right, bottom, top, colour: glass, radius });
}

// Road dust that collects along the bottom.
function addDust(context, width) {
  const dust = context.createLinearGradient(0, down(95), 0, down(BOTTOM));
  dust.addColorStop(0, 'rgba(116, 98, 70, 0)');
  dust.addColorStop(1, 'rgba(116, 98, 70, 0.45)');
  context.fillStyle = dust;
  context.fillRect(0, down(95), width, 95 - BOTTOM);
}

// A banana leaf growing up from `x`, leaning over by `lean`, with cuts along its middle rib.
function drawLeaf(context, x, lean, height, colour) {
  const widest = height * 0.3;
  const middle = down(BOTTOM + height * 0.55);
  const tip = { x: x + lean, y: down(BOTTOM + height) };
  context.fillStyle = colour;
  context.beginPath();
  context.moveTo(x, down(BOTTOM));
  context.quadraticCurveTo(x + lean / 2 - widest, middle, tip.x, tip.y);
  context.quadraticCurveTo(x + lean / 2 + widest, middle, x, down(BOTTOM));
  context.fill();
  for (const share of [0.35, 0.5, 0.65, 0.8]) {
    const rib = { x: x + lean * share, y: BOTTOM + height * share };
    for (const side of [-1, 1]) {
      const end = [rib.x + side * widest * 0.6, rib.y + height * 0.12];
      strokeLine(context, [[rib.x + side * 2, rib.y], end], 1, COLOUR.green);
    }
  }
}

// A round palm leaf with cuts running to its middle.
function drawPalm(context, x, radius) {
  fillCircle(context, x, 48, radius, COLOUR.darkGreen);
  for (let i = 0; i <= 12; i++) {
    const angle = (i / 12) * Math.PI;
    const point = (share) => [
      x + Math.cos(angle) * radius * share,
      48 + Math.sin(angle) * radius * share
    ];
    strokeLine(context, [point(0.62), point(1.05)], 2.6, COLOUR.green);
  }
}

// Window with a sliding pane on top, and seats and a grab pole just visible inside.
function drawWindow(context, left, right) {
  const window = { left, right, bottom: 140, top: 238, radius: 6 };
  fillArea(context, { ...window, colour: COLOUR.frame });
  const inside = { left: left + 3, right: right - 3 };
  fillGlass(context, { ...inside, bottom: 143, top: 235 });
  for (let seat = inside.left + 8; seat + 26 < inside.right; seat += 44) {
    fillArea(context, {
      left: seat,
      right: seat + 24,
      bottom: 143,
      top: 172,
      colour: COLOUR.seat,
      radius: 7
    });
  }
  const middle = (left + right) / 2;
  strokeLine(
    context,
    [
      [inside.left, 222],
      [inside.right, 222]
    ],
    1.6,
    COLOUR.pole
  );
  fillArea(context, { ...inside, bottom: 204, top: 208, colour: COLOUR.frame });
  fillArea(context, {
    left: middle - 1.5,
    right: middle + 1.5,
    bottom: 143,
    top: 206,
    colour: COLOUR.frame
  });
}

// Folding door with a tall pane in each leaf and a yellow handrail.
function drawDoor(context, left, right, leaves) {
  fillArea(context, { left, right, bottom: 44, top: 240, colour: COLOUR.black });
  fillArea(context, { left, right, bottom: 44, top: 48, colour: COLOUR.yellow });
  const width = (right - left) / leaves;
  for (let i = 0; i < leaves; i++) {
    const from = left + i * width;
    fillArea(context, {
      left: from + 2,
      right: from + width - 2,
      bottom: 50,
      top: 236,
      colour: COLOUR.frame,
      radius: 4
    });
    fillGlass(context, {
      left: from + 8,
      right: from + width - 8,
      bottom: 62,
      top: 228,
      radius: 5
    });
    strokeLine(
      context,
      [
        [from + width * 0.7, 88],
        [from + width * 0.7, 138]
      ],
      3,
      COLOUR.yellow
    );
  }
}

// One side. `doors` and `windows` are [from, to, leaves] and [from, to] along the bus, and
// `toAcross` turns such a z into a position on the panel.
function drawSide(context, { doors, windows }, toAcross) {
  const drawBetween = (draw, [from, to], ...rest) => {
    const ends = [toAcross(from), toAcross(to)];
    draw(context, Math.min(...ends), Math.max(...ends), ...rest);
  };
  fillArea(context, {
    left: 0,
    right: SIDE_LENGTH,
    bottom: BOTTOM,
    top: SHOULDER,
    colour: COLOUR.green
  });
  const [frontAxle, rearAxle] = BUS.axles.map((z) => toAcross(z * 100));
  drawPalm(context, rearAxle, 84);
  drawPalm(context, toAcross(-235), 56);
  [
    [-150, 30, 74],
    [-105, -34, 62],
    [95, 26, 70],
    [135, -30, 58],
    [430, -22, 66]
  ].forEach(([z, lean, height]) =>
    drawLeaf(context, toAcross(z), lean, height, COLOUR.paleGreen)
  );
  fillArea(context, {
    left: 0,
    right: SIDE_LENGTH,
    bottom: 128,
    top: 250,
    colour: COLOUR.black
  });
  fillArea(context, {
    left: 0,
    right: SIDE_LENGTH,
    bottom: 121,
    top: 127,
    colour: COLOUR.stripe
  });
  strokeLine(
    context,
    [
      [0, 80],
      [SIDE_LENGTH, 80]
    ],
    1.2,
    'rgba(20, 50, 15, 0.5)'
  );
  writeText(context, 'PUNE CITY BUS', {
    x: toAcross(-20),
    height: 104,
    size: 17,
    maxWidth: 150,
    colour: COLOUR.white
  });
  windows.forEach((window) => drawBetween(drawWindow, window));
  addDust(context, SIDE_LENGTH);
  doors.forEach(([from, to, leaves]) => drawBetween(drawDoor, [from, to], leaves));
  // Shadow under the wheel arches.
  for (const axle of [frontAxle, rearAxle]) {
    fillCircle(context, axle, 50, 61, 'rgba(12, 14, 12, 0.9)');
  }
}

// Splits a stretch into `count` equal windows with posts in between.
function splitWindows(from, to, count) {
  const width = (to - from) / count;
  return Array.from({ length: count }, (_, i) => [
    from + i * width + 3,
    from + (i + 1) * width - 3
  ]);
}

// Passengers get in on the left, at the front and behind the back wheels.
const LEFT_SIDE = {
  doors: [
    [-438, -352, 2],
    [322, 418, 2]
  ],
  windows: [...splitWindows(-342, 312, 5), [424, 462]]
};
// The middle door on the right is for the raised stops in the middle of BRT roads.
const RIGHT_SIDE = {
  doors: [[-90, 60, 4]],
  windows: [[-436, -352], ...splitWindows(-342, -98, 2), ...splitWindows(68, 460, 3)]
};

function drawPlate(context, x, height, width) {
  const half = width / 2;
  fillArea(context, {
    left: x - half,
    right: x + half,
    bottom: height - 7,
    top: height + 7,
    colour: COLOUR.yellow,
    radius: 1.5
  });
  writeText(context, 'MH 12 PB 0000', {
    x,
    height,
    size: 8,
    maxWidth: width - 6,
    colour: '#1a1a1a'
  });
}

function drawFront(context) {
  const middle = END_WIDTH / 2;
  fillArea(context, {
    left: 0,
    right: END_WIDTH,
    bottom: BOTTOM,
    top: SHOULDER,
    colour: COLOUR.green
  });
  // One black mask holds the destination board and the windscreen.
  fillArea(context, {
    left: 9,
    right: END_WIDTH - 9,
    bottom: 112,
    top: 262,
    colour: COLOUR.black,
    radius: 15
  });
  fillGlass(context, {
    left: 18,
    right: END_WIDTH - 18,
    bottom: 124,
    top: 226,
    radius: 9
  });
  // Seats, grab poles and the steering wheel, dimly.
  for (const x of [52, 92, 132, 172]) {
    fillArea(context, {
      left: x,
      right: x + 24,
      bottom: 134,
      top: 162,
      colour: 'rgba(98, 110, 116, 0.55)',
      radius: 7
    });
  }
  for (const x of [84, 156]) {
    strokeLine(
      context,
      [
        [x, 134],
        [x, 222]
      ],
      2,
      'rgba(150, 190, 70, 0.6)'
    );
  }
  context.strokeStyle = COLOUR.black;
  context.lineWidth = 3;
  context.beginPath();
  context.ellipse(66, down(134), 19, 9, 0, 0, Math.PI * 2);
  context.stroke();
  writeText(context, 'PUNE CITY BUS', {
    x: 172,
    height: 132,
    size: 10,
    maxWidth: 80,
    colour: COLOUR.white
  });
  // Grille between the lamps, crossed by green bars.
  fillArea(context, {
    left: 48,
    right: END_WIDTH - 48,
    bottom: 64,
    top: 101,
    colour: COLOUR.black,
    radius: 8
  });
  for (const height of [74, 87]) {
    fillArea(context, {
      left: 52,
      right: END_WIDTH - 52,
      bottom: height,
      top: height + 5,
      colour: COLOUR.green,
      radius: 2
    });
  }
  for (const side of [-1, 1]) {
    const at = (x) => middle + side * x;
    const ends = [at(66), at(114)];
    fillArea(context, {
      left: Math.min(...ends),
      right: Math.max(...ends),
      bottom: 66,
      top: 90,
      colour: COLOUR.black,
      radius: 10
    });
    fillCircle(context, at(78), 78, 8.5, COLOUR.lamp);
    fillCircle(context, at(97), 78, 8, COLOUR.lamp);
    fillCircle(context, at(110), 82, 4, COLOUR.stripe);
    fillCircle(context, at(88), 54, 4.5, COLOUR.lamp);
  }
  strokeLine(
    context,
    [
      [0, 60],
      [END_WIDTH, 60]
    ],
    1.6,
    COLOUR.black
  );
  writeText(context, 'स्वारगेट', {
    x: 30,
    height: 102,
    size: 11,
    maxWidth: 34,
    colour: COLOUR.black
  });
  writeText(context, 'C 420', {
    x: END_WIDTH - 30,
    height: 102,
    size: 10,
    maxWidth: 34,
    colour: COLOUR.yellow
  });
  drawPlate(context, middle, 56, 50);
  addDust(context, END_WIDTH);
}

function drawRear(context) {
  const middle = END_WIDTH / 2;
  fillArea(context, {
    left: 0,
    right: END_WIDTH,
    bottom: BOTTOM,
    top: SHOULDER,
    colour: COLOUR.green
  });
  fillArea(context, {
    left: 14,
    right: END_WIDTH - 14,
    bottom: 154,
    top: 258,
    colour: COLOUR.black,
    radius: 12
  });
  fillGlass(context, {
    left: 24,
    right: END_WIDTH - 24,
    bottom: 174,
    top: 250,
    radius: 9
  });
  // "Do not come so close, we do not know each other."
  writeText(context, 'एवढे जवळ येऊ नका, ओळख नाही', {
    x: middle,
    height: 164,
    size: 11,
    maxWidth: 190,
    colour: COLOUR.white
  });
  // Every bus carries an advertisement here. This one is honest: "The next bus will be empty. We have been saying so for
  // twenty years."
  fillArea(context, {
    left: 10,
    right: END_WIDTH - 10,
    bottom: 104,
    top: 150,
    colour: COLOUR.white
  });
  writeText(context, 'मागची बस रिकामी येत आहे', {
    x: middle,
    height: 137,
    size: 19,
    maxWidth: 200,
    colour: '#1d4f8c'
  });
  writeText(context, '(वीस वर्षे हेच सांगतोय)', {
    x: middle,
    height: 116,
    size: 17,
    maxWidth: 200,
    colour: COLOUR.red
  });
  fillArea(context, {
    left: 10,
    right: END_WIDTH - 10,
    bottom: 98,
    top: 103,
    colour: COLOUR.red
  });
  for (const x of [15, END_WIDTH - 15]) {
    fillArea(context, {
      left: x - 12,
      right: x + 12,
      bottom: 56,
      top: 104,
      colour: COLOUR.black,
      radius: 7
    });
    fillCircle(context, x, 94, 6.5, COLOUR.stripe);
    fillCircle(context, x, 80, 6.5, COLOUR.red);
    fillCircle(context, x, 66, 6.5, COLOUR.lamp);
  }
  writeText(context, 'C-420', {
    x: 50,
    height: 88,
    size: 11,
    maxWidth: 40,
    colour: COLOUR.white
  });
  writeText(context, 'स्वारगेट', {
    x: END_WIDTH - 52,
    height: 88,
    size: 12,
    maxWidth: 44,
    colour: COLOUR.white
  });
  drawPlate(context, middle, 76, 52);
  strokeLine(
    context,
    [
      [0, 55],
      [END_WIDTH, 55]
    ],
    1.6,
    'rgba(20, 50, 15, 0.7)'
  );
  addDust(context, END_WIDTH);
}

// Picture of all four sides of the bus: green with a black window band, leaves and Marathi text.
export function createBusPaint() {
  const drawings = {
    left: (context) => drawSide(context, LEFT_SIDE, (z) => z - SIDE_FROM),
    right: (context) =>
      drawSide(context, RIGHT_SIDE, (z) => SIDE_LENGTH - (z - SIDE_FROM)),
    front: drawFront,
    rear: drawRear
  };
  const map = createCanvasTexture(TEXTURE_WIDTH, TEXTURE_HEIGHT, (context) => {
    for (const [name, { x, y, scale, width }] of Object.entries(PANELS)) {
      context.save();
      context.translate(x, y);
      context.scale(scale, scale);
      context.beginPath();
      context.rect(0, 0, width, HEIGHT);
      context.clip();
      drawings[name](context);
      context.restore();
    }
  });
  map.anisotropy = 8;
  return map;
}
