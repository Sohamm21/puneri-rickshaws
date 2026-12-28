import { createSignAtlas, drawText } from './signAtlas.js';

const CELL_WIDTH = 512;
const CELL_HEIGHT = 128;

export const SIGN_ASPECT = CELL_WIDTH / CELL_HEIGHT;

// An arrow at the left or right end of a board.
function drawArrow(context, direction) {
  const forward = direction === 'right' ? 1 : -1;
  const tip = CELL_WIDTH / 2 + forward * (CELL_WIDTH / 2 - 16);
  const middle = CELL_HEIGHT / 2;
  context.strokeStyle = '#ffffff';
  context.lineWidth = 11;
  context.beginPath();
  context.moveTo(tip - forward * 62, middle);
  context.lineTo(tip, middle);
  context.moveTo(tip - forward * 28, middle - 28);
  context.lineTo(tip, middle);
  context.lineTo(tip - forward * 28, middle + 28);
  context.stroke();
}

// Shops put English first. Street and campus boards put Marathi first.
function drawSign(context, sign) {
  const { name, marathi, isEnglishFirst, arrow, textColour = '#ffffff' } = sign;
  const [primary, secondary] = isEnglishFirst ? [name, marathi] : [marathi, name];
  if (arrow) drawArrow(context, arrow);
  const arrowRoom = arrow ? 84 : 0;
  const centre = {
    x: CELL_WIDTH / 2 + (arrow === 'left' ? 1 : -1) * (arrowRoom / 2),
    maxWidth: CELL_WIDTH - 36 - arrowRoom,
    colour: textColour
  };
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
