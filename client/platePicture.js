import { PLATE_CITY } from '../shared/numberPlates.js';

// Vehicles for hire have black on yellow, and electric ones yellow on green.
const FUEL = { plate: '#f5b400', ink: '#111' };
const ELECTRIC = { plate: '#0b7a3b', ink: '#ffd21f' };
const FONT = 'Arial, "Nirmala UI", "Noto Sans Devanagari", sans-serif';

// Whether a vehicle with this look of shared/looks.js has the plate of an electric one.
export const isElectricLook = (id) => id === 'electric';

// Plate of a vehicle for hire, in the part { x, y, width, height } of a picture. `plate` is what follows
// after the city, on a second line or with `isOneLine` beside it.
export function drawPlate(
  context,
  { x, y, width, height },
  plate,
  { isOneLine = false, isElectric = false } = {}
) {
  const colours = isElectric ? ELECTRIC : FUEL;
  const lines = isOneLine ? [`${PLATE_CITY} ${plate}`] : [PLATE_CITY, plate];
  const lineHeight = (height - 24) / lines.length;
  context.fillStyle = colours.plate;
  context.fillRect(x, y, width, height);
  context.strokeStyle = colours.ink;
  context.lineWidth = 4;
  context.strokeRect(x + 5, y + 5, width - 10, height - 10);
  context.fillStyle = colours.ink;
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
