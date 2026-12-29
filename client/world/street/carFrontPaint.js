import { PLASTIC, SKID_PLATE, dirtyBottom, drawGap, drawOpening } from './carPaints.js';
import { drawPlateFrame } from './platePaint.js';
import { circle, line, polygon } from './paintBoard.js';

// A small round lamp behind clear glass.
function drawFogLamp(area, { at: [x, y], radius }) {
  area.paint(circle(x, y, radius + 0.012), { ...PLASTIC, rise: 0.008 });
  area.paint(circle(x, y, radius), {
    colour: [176, 182, 184],
    roughness: 0.08,
    metalness: 0.9,
    rise: (atX, atY) => 9 * ((atX - x) ** 2 + (atY - y) ** 2) - 0.014
  });
}

// The nose below the bonnet.
export function paintFront(area, { shape, front }) {
  dirtyBottom(area, shape.sill);
  for (const crease of front.creases) {
    area.paint(line(crease, 0.13), {
      rise: (x, y, away) => 0.006 * Math.min(1, -away / 0.065) ** 2,
      bevel: 0.001
    });
  }
  area.paint(
    polygon([
      [-0.05, 0.1],
      [0.9, 0.1],
      [0.9, shape.sill + 0.03],
      [-0.05, shape.sill + 0.03]
    ]),
    PLASTIC
  );
  for (const opening of front.openings) drawOpening(area, opening);
  if (front.skidPlate) {
    area.paint(polygon(front.skidPlate, 0.02), {
      ...SKID_PLATE,
      rise: 0.012,
      bevel: 0.01
    });
  }
  if (front.fogLamp) drawFogLamp(area, front.fogLamp);
  drawGap(area, [
    [-0.05, front.shutLine],
    [0.3, front.shutLine],
    [0.48, front.shutLine - 0.01],
    [0.56, front.shutLine - 0.012]
  ]);
  drawPlateFrame(area, front.plateY);
}
