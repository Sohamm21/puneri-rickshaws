import { createSignAtlas, drawText } from './signAtlas.js';

const CELL_WIDTH = 512;
const CELL_HEIGHT = 128;

export const SIGN_ASPECT = CELL_WIDTH / CELL_HEIGHT;

// Shops put English first. Street and campus boards put Marathi first.
function drawSign(context, { name, marathi, isEnglishFirst, textColour = '#ffffff' }) {
  const [primary, secondary] = isEnglishFirst ? [name, marathi] : [marathi, name];
  const centre = { x: CELL_WIDTH / 2, maxWidth: CELL_WIDTH - 36, colour: textColour };
  drawText(context, primary, { ...centre, y: 48, size: isEnglishFirst ? 54 : 60 });
  drawText(context, secondary, { ...centre, y: 100, size: isEnglishFirst ? 34 : 30 });
}

export function createSigns(signs) {
  return createSignAtlas(signs, {
    columns: 4,
    cellWidth: CELL_WIDTH,
    cellHeight: CELL_HEIGHT,
    draw: drawSign
  });
}
