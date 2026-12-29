// The pictures of all windows on the upper floors: one row for each shape, with four kinds in it.
// litWindows.js chooses one for every bay, so the picture never repeats along a wall.
export const WINDOW_KINDS = 4;
export const WINDOW_SHAPES = 4;

const BAY = 256;
const FLOOR = 220;
export const WINDOW_PICTURE = {
  width: BAY * WINDOW_KINDS,
  height: FLOOR * WINDOW_SHAPES
};

const SILL_Y = 166;

// What each part looks like in the picture, and in the relief. In the relief red is height, green is
// roughness, so that only glass reflects the sky, and blue is where a curtain gets its colour.
const PARTS = {
  shade: { colour: 'rgba(50,42,34,0.35)' },
  frame: { colour: '#a59c8c', relief: 'rgb(225,170,0)' },
  wood: { colour: '#6d5b49', relief: 'rgb(235,170,0)' },
  slat: { colour: '#4c3f33', relief: 'rgb(205,170,0)' },
  sill: { colour: '#c4bbab', relief: 'rgb(235,170,0)' },
  glass: { colour: '#33434d', relief: 'rgb(90,28,0)' },
  sky: { colour: '#5d7480', relief: 'rgb(90,28,0)' },
  curtain: { colour: '#d8d4cc', relief: 'rgb(90,28,255)' },
  fold: { colour: '#aaa69e', relief: 'rgb(90,28,255)' },
  bar: { colour: '#33302c', relief: 'rgb(150,170,0)' },
  hole: { colour: '#2a2622', relief: 'rgb(110,220,0)' },
  machine: { colour: '#d3d3cd', relief: 'rgb(255,150,0)' },
  vent: { colour: '#6f7371', relief: 'rgb(225,170,0)' }
};

// A curtain with folds, pulled over a part of a pane.
function drawCurtain(paint, x, y, width, height) {
  paint('curtain', x, y, width, height);
  for (let fold = 5; fold < width; fold += 11) paint('fold', x + fold, y, 4, height);
}

// Bars in front of a window, as nearly every window in the city has. `isUpright` turns them.
function drawGrille(paint, x, y, width, height, isUpright) {
  const [length, across] = isUpright ? [width, height] : [height, width];
  for (let along = 12; along < length - 4; along += 13) {
    if (isUpright) paint('bar', x + along, y, 2, across);
    else paint('bar', x, y + along, across, 2);
  }
  if (isUpright) paint('bar', x, y + height / 2, width, 3);
  else paint('bar', x + width / 3, y, 2, height);
}

// An air conditioner that fills the lower part of a pane.
function drawWindowCooler(paint, x, bottom) {
  paint('machine', x, bottom - 36, 54, 36);
  for (let row = 0; row < 5; row++) paint('vent', x + 5, bottom - 31 + row * 6, 32, 3);
}

// A shutter with slats that stands open beside the window.
function drawShutterLeaf(paint, x, y, width, height) {
  paint('wood', x, y, width, height);
  for (let row = 6; row < height - 6; row += 8) {
    paint('slat', x + 4, y + row, width - 8, 4);
  }
}

// A window of some panes next to each other. `kind` says what hangs in front of it or behind it.
function drawPanes(paint, { left, top, panes, paneWidth }, kind) {
  const height = SILL_Y - top - 8;
  const width = panes * (paneWidth + 8) + 8;
  paint('shade', left - 2, top - 8, width + 8, height + 22);
  paint('frame', left, top - 8, width, height + 16);
  for (let pane = 0; pane < panes; pane++) {
    const x = left + 8 + pane * (paneWidth + 8);
    paint('glass', x, top, paneWidth, height);
    paint('sky', x, top, paneWidth, height * 0.3);
    const isSide = pane === 0 || pane === panes - 1;
    if (kind === 0 && isSide) {
      drawCurtain(
        paint,
        pane === 0 ? x : x + paneWidth * 0.4,
        top,
        paneWidth * 0.6,
        height
      );
    }
    if (kind === 1 && pane !== panes - 1) drawCurtain(paint, x, top, paneWidth, height);
  }
  const inside = [left + 8, top, width - 16, height];
  if (kind === 0) drawGrille(paint, ...inside, false);
  if (kind === 1 || kind === 3) drawGrille(paint, ...inside, true);
  if (kind === 2) {
    const leaf = Math.min(paneWidth * 0.8, left - 8);
    drawShutterLeaf(paint, left - leaf, top - 4, leaf, height + 8);
    drawShutterLeaf(
      paint,
      left + width - paneWidth * 0.7,
      top - 4,
      paneWidth * 0.7,
      height + 8
    );
  }
  if (kind === 3) drawWindowCooler(paint, left + 9, SILL_Y - 8);
  paint('sill', left - 8, SILL_Y, width + 16, 9);
}

// Openings in the wall of a staircase, through which the wind blows.
function drawStairBlocks(paint) {
  paint('frame', 88, 18, 80, 190);
  for (let row = 0; row < 9; row++) {
    for (let column = 0; column < 4; column++) {
      paint('hole', 93 + column * 18, 24 + row * 20, 13, 14);
    }
  }
}

// The tall strip of glass louvres that some staircases have.
function drawStairLouvres(paint) {
  paint('frame', 92, 0, 72, 220);
  for (let row = 0; row < 11; row++) {
    paint(row % 4 === 1 ? 'sky' : 'glass', 99, row * 20 + 3, 58, 15);
  }
}

// The small window of a bathroom.
function drawBathroom(paint) {
  paint('shade', 102, 78, 58, 52);
  paint('frame', 100, 76, 56, 50);
  for (let row = 0; row < 4; row++) paint('sky', 107, 82 + row * 10, 42, 7);
}

const SHAPES = [
  { left: 58, top: 56, panes: 2, paneWidth: 58 },
  { left: 32, top: 72, panes: 3, paneWidth: 54 },
  { left: 82, top: 50, panes: 2, paneWidth: 36 }
];

// Draws all windows, with `paint(part, x, y, width, height)`.
function drawAll(paint) {
  const at = (column, row) => (part, x, y, width, height) =>
    paint(part, x + column * BAY, y + row * FLOOR, width, height);
  SHAPES.forEach((shape, row) => {
    for (let kind = 0; kind < WINDOW_KINDS; kind++) drawPanes(at(kind, row), shape, kind);
  });
  const last = SHAPES.length;
  drawStairBlocks(at(0, last));
  drawStairLouvres(at(1, last));
  drawBathroom(at(2, last));
  drawPanes(at(3, last), { left: 100, top: 90, panes: 1, paneWidth: 40 }, 1);
}

// Draws the windows on a wall, in their colours or as `colour` or `relief`.
export function drawWindows(context, look) {
  drawAll((part, x, y, width, height) => {
    const fill = PARTS[part][look];
    if (!fill) return;
    context.fillStyle = fill;
    context.fillRect(x, y, width, height);
  });
}
