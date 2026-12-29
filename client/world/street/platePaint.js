import { PLATE_SIZE } from './carAtlas.js';
import { PLASTIC } from './carPaints.js';
import { line, rectangle } from './paintBoard.js';

// Metres. The writing gets narrower if it would come closer to the edge than `margin`.
const LETTER = {
  width: 0.0235,
  height: 0.052,
  gap: 0.0115,
  space: 0.019,
  stroke: 0.0082
};
const MARGIN = 0.028;
const WHITE = [234, 234, 228];
const YELLOW = [240, 176, 6];
const INK = [16, 16, 18];
// Every character as lines through points of tenths, from 0 to 10 across and up.
const GLYPHS = {
  A: ['0,0 5,10 10,0', '2,4 8,4'],
  B: ['0,0 0,10 8,10 10,8 8,5 0,5', '8,5 10,3 8,0 0,0'],
  C: ['10,8 8,10 2,10 0,8 0,2 2,0 8,0 10,2'],
  D: ['0,0 0,10 7,10 10,7 10,3 7,0 0,0'],
  E: ['10,0 0,0 0,10 10,10', '0,5 8,5'],
  F: ['0,0 0,10 10,10', '0,5 8,5'],
  G: ['10,8 8,10 2,10 0,8 0,2 2,0 8,0 10,2 10,5 6,5'],
  H: ['0,0 0,10', '10,0 10,10', '0,5 10,5'],
  J: ['10,10 10,2 8,0 2,0 0,2'],
  K: ['0,0 0,10', '10,10 0,4', '3,6 10,0'],
  L: ['0,10 0,0 10,0'],
  M: ['0,0 0,10 5,4 10,10 10,0'],
  I: ['5,0 5,10'],
  N: ['0,0 0,10 10,0 10,10'],
  O: ['2,0 0,2 0,8 2,10 8,10 10,8 10,2 8,0 2,0'],
  P: ['0,0 0,10 8,10 10,8 10,6 8,4 0,4'],
  Q: ['2,0 0,2 0,8 2,10 8,10 10,8 10,2 8,0 2,0', '6,3 10,-1'],
  R: ['0,0 0,10 8,10 10,8 10,6 8,5 0,5', '5,5 10,0'],
  S: ['10,8 8,10 2,10 0,8 0,6 2,5 8,5 10,4 10,2 8,0 2,0 0,2'],
  T: ['0,10 10,10', '5,10 5,0'],
  V: ['0,10 5,0 10,10'],
  W: ['0,10 2,0 5,6 8,0 10,10'],
  X: ['0,0 10,10', '0,10 10,0'],
  Z: ['0,10 10,10 0,0 10,0'],
  0: ['2,0 0,2 0,8 2,10 8,10 10,8 10,2 8,0 2,0'],
  1: ['2,8 6,10 6,0'],
  2: ['0,8 2,10 8,10 10,8 10,6 0,0 10,0'],
  3: ['0,9 2,10 8,10 10,8 8,5 4,5', '8,5 10,3 8,0 2,0 0,1'],
  4: ['8,0 8,10 0,3 10,3'],
  5: ['10,10 1,10 0,5 7,6 10,4 10,2 8,0 2,0 0,1'],
  6: ['9,10 4,10 0,5 0,2 2,0 8,0 10,2 10,4 8,6 2,6 0,4'],
  7: ['0,10 10,10 4,0'],
  8: ['2,5 0,7 0,8 2,10 8,10 10,8 10,7 8,5 2,5 0,3 0,2 2,0 8,0 10,2 10,3 8,5'],
  9: ['1,0 6,0 10,5 10,8 8,10 2,10 0,8 0,6 2,4 8,4 10,6']
};

const readGlyph = (character) =>
  GLYPHS[character].map((path) =>
    path.split(' ').map((point) => point.split(',').map((value) => value / 10))
  );

// The strokes of a text as lists of [x, y] in metres around its middle, and its width. `letter` has the width and
// height of a letter, the gap between two, and the width of a space.
export function layOutText(text, letter) {
  let across = 0;
  const strokes = [];
  for (const character of text) {
    if (character === ' ') {
      across += letter.space;
      continue;
    }
    for (const path of readGlyph(character)) {
      strokes.push(
        path.map(([x, y]) => [across + x * letter.width, (y - 0.5) * letter.height])
      );
    }
    across += letter.width + letter.gap;
  }
  const width = across - letter.gap;
  return {
    width,
    strokes: strokes.map((path) => path.map(([x, y]) => [x - width / 2, y]))
  };
}

// The strokes of a number plate, squeezed if they would not fit.
export function layOutNumber(number) {
  const { strokes, width } = layOutText(number, LETTER);
  const squeeze = Math.min(1, (PLATE_SIZE.width - MARGIN * 2) / width);
  return strokes.map((path) => path.map(([x, y]) => [x * squeeze, y]));
}

// Paints a number plate: black on yellow for taxis, and on white for everybody else.
export function paintPlate(area, { number, isTaxi }) {
  const [width, height] = [PLATE_SIZE.width / 2, PLATE_SIZE.height / 2];
  area.paint(rectangle(-0.4, -0.1, 0.4, 0.1), { colour: INK, roughness: 0.5 });
  area.paint(
    rectangle(-width + 0.006, -height + 0.006, width - 0.006, height - 0.006, 0.006),
    {
      colour: isTaxi ? YELLOW : WHITE,
      roughness: 0.45
    }
  );
  for (const path of layOutNumber(number)) {
    area.paint(line(path, LETTER.stroke), { colour: INK, roughness: 0.5, rise: 0.001 });
  }
}

// The dark holder that a plate is screwed to.
export function drawPlateFrame(area, y) {
  const [width, height] = [PLATE_SIZE.width / 2 + 0.008, PLATE_SIZE.height / 2 + 0.008];
  area.paint(rectangle(-0.05, y - height, width, y + height, 0.006), PLASTIC);
}
