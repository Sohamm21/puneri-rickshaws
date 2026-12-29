import { PLATE_CITY } from '../shared/numberPlates.js';

const YELLOW = '#f5b400';
const INK = '#111';
const FONT = 'Arial, "Nirmala UI", "Noto Sans Devanagari", sans-serif';

// Yellow plate of a vehicle for hire, in the part { x, y, width, height } of a picture. `plate` is what follows
// after the city, on a second line or with `isOneLine` beside it.
export function drawPlate(context, { x, y, width, height }, plate, isOneLine = false) {
  const lines = isOneLine ? [`${PLATE_CITY} ${plate}`] : [PLATE_CITY, plate];
  const lineHeight = (height - 24) / lines.length;
  context.fillStyle = YELLOW;
  context.fillRect(x, y, width, height);
  context.strokeStyle = INK;
  context.lineWidth = 4;
  context.strokeRect(x + 5, y + 5, width - 10, height - 10);
  context.fillStyle = INK;
  context.font = `bold ${isOneLine ? 46 : 54}px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  lines.forEach((line, i) =>
    context.fillText(
      line,
      x + width / 2,
      y + 14 + lineHeight * (i + 0.5),
      // Longer ones are squeezed.
      width - 24
    )
  );
}
