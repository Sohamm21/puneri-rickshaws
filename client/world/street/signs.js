import { createSignAtlas, drawText } from './signAtlas.js';

const CELL_WIDTH = 512;
const CELL_HEIGHT = 128;

export const SIGN_ASPECT = CELL_WIDTH / CELL_HEIGHT;

function drawSign(context, { name, marathi, textColour = '#ffffff' }) {
  const centre = { x: CELL_WIDTH / 2, maxWidth: CELL_WIDTH - 36, colour: textColour };
  drawText(context, marathi, { ...centre, y: 50, size: 60 });
  drawText(context, name, { ...centre, y: 102, size: 30 });
}

export function createSigns(signs) {
  return createSignAtlas(signs, {
    columns: 4,
    cellWidth: CELL_WIDTH,
    cellHeight: CELL_HEIGHT,
    draw: drawSign
  });
}
