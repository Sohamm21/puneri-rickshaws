import { clamp, lerp } from '../../../shared/math.js';
import { GLOSS, PLASTIC, RUBBER, drawGap, drawGlass } from './carPaints.js';
import { line, polygon } from './paintBoard.js';

const GLASS_ROWS = 5;
// Where the windscreen ends at the sides, as a column of carSurface.js.
const GLASS_COLUMN = 0.76;
// The folds along the bonnet, from the lamps to the windscreen.
const RIDGE = { front: 0.36, rear: 0.5, height: 0.009, inside: 0.24, outside: 0.12 };

// Outline of the windscreen as [z, x], up to the middle of the car and a little beyond.
function listWindscreen(surface, { belt, glassTop }) {
  const edge = Array.from({ length: GLASS_ROWS + 1 }, (_, i) => {
    const [x, , z] = surface.getPoint(
      GLASS_COLUMN,
      lerp(belt + 0.022, glassTop + 0.004, i / GLASS_ROWS)
    );
    return [z, x];
  });
  return edge;
}

// The bonnet, windscreen, roof and boot lid, seen from above.
export function paintTop(area, { shape, surface }) {
  const { belt, glassTop, hasBoot } = shape;
  const row = surface.findRow(belt);
  const cowl = surface.getPointInRow(0, row)[2];
  const [, , nose] = surface.getPointInRow(0, 4);
  const getRidge = (z) => {
    const back = clamp((z - nose) / (cowl - nose), 0, 1);
    return lerp(RIDGE.front, RIDGE.rear, back);
  };
  area.shape((z, x) => {
    if (z > cowl) return 0;
    const away = x - getRidge(z);
    const reach = away > 0 ? RIDGE.outside : RIDGE.inside;
    return RIDGE.height * Math.max(0, 1 - Math.abs(away) / reach) ** 2;
  });
  const windscreen = listWindscreen(surface, shape);
  const [[foot, footX]] = windscreen;
  // The gap round the bonnet, and the black tray that the wipers stand in.
  drawGap(
    area,
    [
      [nose - 0.1, 0.62],
      [nose + 0.1, 0.655],
      [foot - 0.16, 0.66],
      [foot - 0.06, 0.6]
    ],
    0.0075
  );
  const bend = 0.13;
  const getFoot = (x) => foot - bend + bend * (x / footX) ** 2.4;
  const across = [-0.05, 0.1, 0.25, 0.4, 0.5, 0.6, footX];
  area.paint(
    polygon([
      ...across.map((x) => [getFoot(Math.max(0, x)) - 0.075, x]),
      ...across.toReversed().map((x) => [getFoot(Math.max(0, x)) + 0.05, x])
    ]),
    { ...PLASTIC, rise: -0.004 }
  );
  const head = windscreen.at(-1)[0];
  drawGlass(
    area,
    [
      ...windscreen,
      [head - 0.03, windscreen.at(-1)[1] * 0.6],
      [head - 0.035, -0.05],
      ...across.map((x) => [getFoot(Math.max(0, x)), x]).slice(0, -1)
    ],
    { radius: 0.02, border: 0.026 }
  );
  // Rubber in the grooves along both sides of the roof.
  const [roofX] = surface.getPoint(1.5, glassTop + 0.03);
  const [, , roofEnd] = surface.getPoint(3, glassTop + 0.02);
  area.paint(
    line(
      [
        [head + 0.17, roofX * 0.86],
        [roofEnd - 0.16, roofX * 0.84]
      ],
      0.016
    ),
    {
      ...RUBBER,
      rise: -0.006
    }
  );
  if (hasBoot) {
    const [, , lidFront] = surface.getPoint(3, shape.rearGlass.from - 0.03);
    drawGap(
      area,
      [
        [lidFront, -0.05],
        [lidFront - 0.01, 0.5],
        [lidFront + 0.03, 0.6],
        [lidFront + 0.12, 0.655],
        [1.95, 0.665]
      ],
      0.0075
    );
  } else {
    area.paint(
      line(
        [
          [roofEnd, -0.05],
          [roofEnd - 0.02, roofX * 0.8]
        ],
        0.012
      ),
      GLOSS
    );
  }
}
