import {
  BLACK,
  CHROME,
  GLOSS,
  PLASTIC,
  SKID_PLATE,
  dirtyBottom,
  drawGap,
  drawGlass,
  drawOpening,
  shadeLedge
} from './carPaints.js';
import { drawPlateFrame } from './platePaint.js';
import { clip, line, polygon, rectangle } from './paintBoard.js';

const GLASS_ROWS = 4;
// The orange wires that keep the back window clear.
const WIRES = { gap: 0.034, width: 0.0022 };

// Back window with heating wires, a rear shelf and the high brake lamp.
function drawBackWindow(area, surface, { rearGlass }) {
  const { from, to, column } = rearGlass;
  const edge = Array.from({ length: GLASS_ROWS + 1 }, (_, i) => {
    const y = from + ((to - from) * i) / GLASS_ROWS;
    return [surface.getPoint(3 - column, y)[0], y];
  });
  const outline = [[-0.05, from], ...edge, [-0.05, to]];
  drawGlass(area, outline, {
    radius: 0.035,
    border: 0.03,
    addInside(pane) {
      const shelf = polygon(
        [
          [0.16, from],
          [0.46, from],
          [0.44, from + 0.15],
          [0.2, from + 0.15]
        ],
        0.04
      );
      area.paint(clip(shelf, pane), { colour: BLACK, opacity: 0.6, roughness: 0.05 });
      for (let y = from + 0.07; y < to - 0.05; y += WIRES.gap) {
        area.paint(
          clip(
            line(
              [
                [-0.05, y],
                [0.7, y]
              ],
              WIRES.width
            ),
            pane,
            0.02
          ),
          {
            colour: [96, 62, 38],
            roughness: 0.1,
            opacity: 0.55
          }
        );
      }
    }
  });
  area.paint(rectangle(-0.1, to - 0.034, 0.1, to - 0.012, 0.006), {
    colour: [150, 14, 12],
    roughness: 0.15,
    rise: 0.006
  });
}

// The tail from the road up to the roof.
export function paintRear(area, { shape, surface, relief, rear }) {
  const { bumperTop, plateY, plateRecess, trim, lower, reflector } = rear;
  area.shape(relief.getRear);
  dirtyBottom(area, shape.sill);
  if (rear.band) area.paint(polygon(rear.band, 0.01), { ...GLOSS, rise: -0.003 });
  drawBackWindow(area, surface, shape);
  drawGap(area, rear.lid, 0.0075);
  shadeLedge(area, bumperTop, -0.05, 0.9);
  // The gap above the bumper comes round the corner and ends below the lamp.
  drawGap(area, [
    [0.64, bumperTop + 0.002],
    [0.95, bumperTop + 0.002]
  ]);
  drawOpening(area, { outline: lower, radius: 0.03, style: 'plain' });
  if (rear.skidPlate) {
    area.paint(polygon(rear.skidPlate, 0.02), {
      ...SKID_PLATE,
      rise: 0.02,
      bevel: 0.012
    });
  }
  const { width, bottom, top } = plateRecess;
  area.paint(rectangle(-0.05, bottom, width, top, 0.03), {
    colour: [0, 0, 0],
    paintLeft: 0.86,
    rise: -0.016,
    bevel: 0.022
  });
  drawPlateFrame(area, plateY);
  if (trim.finish === 'chrome') {
    area.paint(
      line(
        [
          [-0.05, trim.y],
          [trim.width, trim.y]
        ],
        0.02
      ),
      { ...CHROME, rise: 0.006 }
    );
  }
  // The handle of the lid hides below the trim.
  area.paint(rectangle(-0.05, trim.y - 0.034, 0.09, trim.y - 0.012, 0.004), PLASTIC);
  const [left, low, right, high] = reflector;
  area.paint(rectangle(left - 0.012, low - 0.01, right + 0.012, high + 0.01, 0.014), {
    ...PLASTIC,
    rise: -0.008,
    bevel: 0.01
  });
  area.paint(rectangle(left, low, right, high, 0.01), {
    colour: (x, y) =>
      Math.sin(x * 420) * Math.sin(y * 420) > 0 ? [168, 16, 14] : [120, 8, 8],
    roughness: 0.15,
    rise: 0.006
  });
}
