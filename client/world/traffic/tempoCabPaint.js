import { lerp } from '../../../shared/math.js';
import {
  BLACK,
  PLASTIC,
  RUBBER,
  dirtyBottom,
  drawGap,
  drawGlass,
  drawOpening,
  shadeLedge
} from '../street/carPaints.js';
import { circle, clip, line, polygon, rectangle } from '../street/paintBoard.js';
import { drawPlateFrame } from '../street/platePaint.js';
import { CAB, FRONT_PLATE_Y, OPENINGS, TEMPO } from './tempoShape.js';
import { drawScratches } from './tempoWear.js';

// Grey plastic that has stood in the sun for years.
const OLD_PLASTIC = { colour: [46, 47, 49], roughness: 0.78 };
const SHADOW = { colour: [0, 0, 0], roughness: 0.6 };
const AMBER = { colour: [214, 96, 10], roughness: 0.1 };
const SUN_FILM = { colour: [18, 60, 44], roughness: 0.06 };
// The dirt begins at this height and gets less further up, all round the cab.
const DIRT = 0.27;
const GLASS_ROWS = 6;
// The windscreen ends at this column of the cab at each side.
const GLASS_COLUMN = 0.79;
const DOOR = { front: -1.44, back: -0.6, bottom: 0.345 };
export const DOOR_HANDLE = [-0.71, 0.895];

// Outline of the windscreen as [x, y], up to the middle of the cab and a little beyond.
export function listWindscreen() {
  return Array.from({ length: GLASS_ROWS + 1 }, (_, i) => {
    const y = lerp(CAB.belt + 0.03, CAB.glassTop, i / GLASS_ROWS);
    return [TEMPO.surface.getPoint(GLASS_COLUMN, y)[0], y];
  });
}

// The bumper is one piece of plastic with a groove along it. The front and the side each show a part of it, so both
// paint it alike.
function drawBumper(area, from, to) {
  const top = CAB.bumperTop + 0.006;
  area.paint(rectangle(from, 0.1, to, top), OLD_PLASTIC);
  const groove = [
    [from, 0.415],
    [to, 0.415]
  ];
  area.paint(line(groove, 0.008), { ...SHADOW, opacity: 0.6, rise: -0.002 });
  shadeLedge(area, top, from, to);
}

// Everything on the cab that is seen from ahead.
export function paintCabFront(area) {
  area.shape(TEMPO.relief.getFront);
  drawBumper(area, -0.1, 0.9);
  for (const opening of OPENINGS) drawOpening(area, opening);
  // A round recess for a fog lamp, which the cheapest version comes without.
  area.paint(circle(0.55, 0.36, 0.042), { ...SHADOW, rise: -0.012, bevel: 0.012 });
  area.paint(circle(0.55, 0.36, 0.03), OLD_PLASTIC);
  drawPlateFrame(area, FRONT_PLATE_Y);
  dirtyBottom(area, DIRT);
  // The lid between the lamps and the windscreen.
  drawGap(area, [
    [-0.05, 0.9],
    [0.5, 0.895],
    [0.57, 0.86],
    [0.6, 0.79]
  ]);
  // The tray that the wipers stand in, with slits for air.
  const [footX, foot] = listWindscreen()[0];
  area.paint(
    polygon([
      [-0.05, foot - 0.075],
      [0.4, foot - 0.07],
      [footX - 0.04, foot - 0.045],
      [footX, foot + 0.02],
      [-0.05, foot + 0.02]
    ]),
    { ...PLASTIC, rise: -0.005 }
  );
  for (let x = 0.08; x < 0.5; x += 0.03) {
    area.paint(rectangle(x, foot - 0.058, x + 0.014, foot - 0.03), SHADOW);
  }
  const outline = [[-0.05, foot], ...listWindscreen(), [-0.05, CAB.glassTop + 0.008]];
  drawGlass(area, outline, {
    radius: 0.05,
    border: 0.02,
    addInside: (pane) => paintInside(area, pane)
  });
  drawScratches(area, { seed: 3, count: 16, bounds: [0.05, 0.3, 0.7, 0.53], size: 0.05 });
}

// What shows through the windscreen: two seats, the dashboard, and a strip of green film along the top.
function paintInside(area, pane) {
  const { glassTop, belt } = CAB;
  const seat = polygon(
    [
      [0.17, belt],
      [0.52, belt],
      [0.49, 1.3],
      [0.43, 1.34],
      [0.42, 1.45],
      [0.27, 1.45],
      [0.26, 1.34],
      [0.2, 1.3]
    ],
    0.04
  );
  area.paint(clip(seat, pane), { colour: BLACK, roughness: 0.05, opacity: 0.7 });
  area.paint(clip(rectangle(-0.1, belt, 0.8, belt + 0.1), pane), {
    colour: [30, 32, 34],
    roughness: 0.05
  });
  area.paint(clip(rectangle(-0.1, glassTop - 0.1, 0.8, glassTop + 0.1), pane), {
    ...SUN_FILM,
    opacity: (x, y) => 0.55 + 4 * (y - glassTop + 0.1)
  });
}

// The door, by the gap around it, which bends round the wheel arch.
function drawDoor(area) {
  const { belt, axles, wheelRadius, glassTop } = CAB;
  const { front, back, bottom } = DOOR;
  const arch = wheelRadius + 0.13;
  const round = [1.35, 1, 0.65, 0.3].map((angle) => [
    axles[0] + Math.cos(angle) * arch,
    wheelRadius + Math.sin(angle) * arch
  ]);
  drawGap(area, [
    [front + 0.02, belt - 0.012],
    [front, belt - 0.12],
    [front, round[0][1] + 0.05],
    ...round,
    [axles[0] + arch + 0.02, bottom + 0.03],
    [axles[0] + arch + 0.06, bottom],
    [back - 0.01, bottom],
    [back, bottom + 0.04],
    [back, belt],
    [back, glassTop - 0.03],
    [back - 0.04, glassTop + 0.012],
    [-1.06, glassTop + 0.012],
    [front + 0.02, belt - 0.012]
  ]);
  // Hinges at its front edge.
  for (const y of [0.76, 0.93]) {
    area.paint(rectangle(front - 0.028, y - 0.022, front - 0.006, y + 0.022, 0.004), {
      colour: [0, 0, 0],
      paintLeft: 0.75,
      rise: 0.006
    });
  }
}

// One side of the cab, which both of its sides use.
export function paintCabSide(area) {
  const { belt, sill, axles, wheelRadius, window } = CAB;
  const arch = wheelRadius + 0.05;
  area.shape(TEMPO.relief.getSide);
  // The bumper comes round the corner, up to the wheel.
  drawBumper(area, -2.1, axles[0] - arch * 0.95);
  area.paint(rectangle(-2, 0.1, 0, sill + 0.03), PLASTIC);
  drawDoor(area);
  dirtyBottom(area, DIRT);
  drawGlass(area, window, {
    radius: 0.045,
    border: 0.022,
    addInside(pane) {
      const seat = polygon(
        [
          [-0.95, belt],
          [-0.66, belt],
          [-0.63, 1.34],
          [-0.65, 1.46],
          [-0.74, 1.46],
          [-0.78, 1.32]
        ],
        0.04
      );
      area.paint(clip(seat, pane), { colour: BLACK, roughness: 0.05, opacity: 0.75 });
      // The small pane at the front does not wind down.
      const bar = [
        [-1.13, belt],
        [-1.11, 1.62]
      ];
      area.paint(clip(line(bar, 0.024), pane), { ...RUBBER, rise: 0.003 });
    }
  });
  // The rubber lip that the window slides into.
  area.paint(
    line(
      [
        [window[0][0] + 0.02, belt - 0.004],
        [window[1][0], belt - 0.004]
      ],
      0.02
    ),
    { ...RUBBER, rise: 0.005 }
  );
  // The hollow behind the handle.
  const [z, y] = DOOR_HANDLE;
  area.paint(rectangle(z - 0.075, y - 0.026, z + 0.075, y + 0.022, 0.014), {
    colour: [0, 0, 0],
    paintLeft: 0.6,
    rise: -0.011,
    bevel: 0.014
  });
  area.paint(circle(z + 0.055, y - 0.05, 0.011), { ...PLASTIC, rise: 0.002 });
  // The indicator on the wing.
  area.paint(rectangle(-1.565, 0.845, -1.505, 0.877, 0.008), PLASTIC);
  area.paint(rectangle(-1.558, 0.851, -1.512, 0.871, 0.006), { ...AMBER, rise: 0.005 });
  // Slits behind the door that the engine below the seats breathes through.
  for (let up = 0.56; up < 0.74; up += 0.03) {
    area.paint(rectangle(-0.576, up, -0.535, up + 0.013), SHADOW);
  }
  area.paint(circle(axles[0], wheelRadius, arch), { ...RUBBER, roughness: 0.9 });
  // None on the lip of the wheel arch, where they would be smeared.
  drawScratches(area, {
    seed: 8,
    count: 10,
    bounds: [-1.35, 0.68, -0.66, 0.8],
    size: 0.06
  });
  drawScratches(area, {
    seed: 9,
    count: 5,
    bounds: [-0.84, 0.38, -0.68, 0.6],
    size: 0.06
  });
  drawScratches(area, {
    seed: 5,
    count: 12,
    bounds: [-1.85, 0.34, -1.6, 0.54],
    size: 0.05
  });
}

// The back of the cab, with its window behind the load.
export function paintCabBack(area) {
  dirtyBottom(area, 0.7);
  drawGlass(
    area,
    [
      [-0.05, 1.2],
      [0.46, 1.2],
      [0.45, 1.53],
      [-0.05, 1.53]
    ],
    {}
  );
  for (const y of [0.78, 0.9, 1.02]) {
    area.paint(rectangle(-0.05, y, 0.55, y + 0.05, 0.02), { rise: 0.008, bevel: 0.016 });
  }
}

// The roof as [z, away from its middle], with folds along it and a groove for the rain.
export function paintRoof(area) {
  for (const x of [0.12, 0.3]) {
    area.paint(rectangle(-0.92, x - 0.03, -0.62, x + 0.03, 0.02), {
      rise: 0.008,
      bevel: 0.02
    });
  }
  area.paint(rectangle(-2, -1, 0, 1), {
    ...SHADOW,
    colour: [128, 112, 90],
    opacity: 0.09
  });
}
