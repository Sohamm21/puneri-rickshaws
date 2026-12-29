import { createRandom } from '../../../shared/random.js';
import { circle, clip, edgeOf, line, polygon, rectangle } from '../street/paintBoard.js';
import { layOutText } from '../street/platePaint.js';

// Pictures of what lies on a tempo, from 0 to 1. Each thing keeps its own colour, and these darken it and draw on it.
const ALL = rectangle(-0.1, -0.1, 1.1, 1.1);
const BLACK = [0, 0, 0];
const INK = { colour: [52, 38, 30], roughness: 0.85, opacity: 0.8 };
const PARCEL_TAPE = { colour: [170, 124, 70], roughness: 0.22, opacity: 0.88 };
const GRIME = [70, 56, 40];

// Leaves `share` of the thing's own colour.
const shade = (share, opacity = 1) => ({
  colour: BLACK,
  paintLeft: share,
  roughness: 0.85,
  opacity
});

// Dark along all edges, where dirt gathers and corners wear off.
function drawWornEdges(area, amount) {
  area.paint(ALL, {
    colour: GRIME,
    roughness: 0.9,
    opacity: (x, y) => {
      const away = Math.min(x, y, 1 - x, 1 - y);
      return amount * Math.max(0, 1 - away / 0.09) ** 2;
    }
  });
}

// Stains of all sizes.
function drawStains(area, seed, count) {
  const random = createRandom(seed);
  for (let i = 0; i < count; i++) {
    const [x, y, size] = [random(), random(), 0.03 + 0.09 * random()];
    area.paint(circle(x, y, size), {
      colour: GRIME,
      roughness: 0.9,
      opacity: (atX, atY, away) => 0.22 * Math.min(1, -away / size)
    });
  }
}

// The writing on the side of a box or a sack.
function drawPrint(area, text, [x, y], letter, paint) {
  for (const path of layOutText(text, letter).strokes) {
    area.paint(
      line(
        path.map(([atX, atY]) => [x + atX, y + atY]),
        letter.stroke
      ),
      paint
    );
  }
}

// An arrow that says which way is up.
function drawArrow(area, x, y) {
  area.paint(rectangle(x - 0.012, y, x + 0.012, y + 0.1), INK);
  area.paint(
    polygon([
      [x - 0.038, y + 0.09],
      [x + 0.038, y + 0.09],
      [x, y + 0.15]
    ]),
    INK
  );
}

// The side of a carton, with the end of the tape over its lid, and what is printed on it.
export function paintCartonSide(area) {
  area.paint(ALL, {
    ...shade(0.93),
    paintLeft: 0.93,
    // The waves inside the cardboard show through.
    rise: (x) => 0.0005 * Math.sin(x * 260)
  });
  drawStains(area, 31, 9);
  area.paint(rectangle(0.45, 0.76, 0.55, 1.1), { ...PARCEL_TAPE, rise: 0.003 });
  area.paint(rectangle(0.45, -0.1, 0.55, 0.16), { ...PARCEL_TAPE, rise: 0.003 });
  drawPrint(
    area,
    'FRAGILE',
    [0.3, 0.36],
    { width: 0.04, height: 0.09, gap: 0.018, space: 0.03, stroke: 0.013 },
    { ...INK, colour: [150, 30, 24] }
  );
  area.paint(edgeOf(rectangle(0.07, 0.28, 0.53, 0.44, 0.02), 0.008), {
    ...INK,
    colour: [150, 30, 24]
  });
  drawArrow(area, 0.74, 0.28);
  drawArrow(area, 0.86, 0.28);
  area.paint(rectangle(0.69, 0.25, 0.91, 0.264), INK);
  // A label with lines of small writing.
  area.paint(rectangle(0.66, 0.55, 0.92, 0.78), {
    colour: [226, 224, 214],
    roughness: 0.6
  });
  for (let y = 0.58; y < 0.75; y += 0.034) {
    area.paint(rectangle(0.685, y, 0.8 + 0.09 * Math.sin(y * 90), y + 0.012), INK);
  }
  // Open slots to carry it by, and corners pushed in.
  area.paint(
    line(
      [
        [0.17, 0.7],
        [0.29, 0.7]
      ],
      0.045
    ),
    { ...shade(0.1), rise: -0.01 }
  );
  drawWornEdges(area, 0.55);
}

// The lid of a carton: two flaps that meet below a strip of tape.
export function paintCartonTop(area) {
  area.paint(ALL, { ...shade(1), rise: (x) => 0.0005 * Math.sin(x * 260) });
  drawStains(area, 37, 12);
  area.paint(rectangle(0.496, -0.1, 0.504, 1.1), { ...shade(0.25), rise: -0.004 });
  area.paint(rectangle(0.44, -0.1, 0.56, 1.1), { ...PARCEL_TAPE, rise: 0.003 });
  drawWornEdges(area, 0.5);
}

// A woven plastic sack seen from above, along its length: sewn up at both ends, with a faded band printed across.
export function paintSack(area) {
  const weave = (x, y) => Math.sin(x * 250) * Math.sin(y * 210);
  area.paint(ALL, {
    colour: BLACK,
    paintLeft: 0.95,
    roughness: 0.75,
    rise: (x, y) => 0.0005 * weave(x, y) + 0.012 * Math.sin(x * 13 + Math.sin(y * 9) * 2)
  });
  for (const [from, to] of [
    [0.27, 0.3],
    [0.7, 0.73]
  ]) {
    area.paint(rectangle(from, -0.1, to, 1.1), {
      colour: [36, 84, 132],
      roughness: 0.75,
      opacity: 0.6
    });
  }
  // The writing is on both long sides, and the plain top gets dirty.
  const letter = { width: 0.045, height: 0.1, gap: 0.024, space: 0.025, stroke: 0.017 };
  const print = { colour: [150, 34, 28], roughness: 0.75, opacity: 0.72 };
  for (const y of [0.26, 0.74]) {
    drawPrint(area, '50 KG', [0.5, y], letter, print);
    for (const away of [-0.09, 0.09]) {
      area.paint(rectangle(0.33, y + away - 0.012, 0.67, y + away + 0.012), print);
    }
  }
  // Both ends are sewn up, and grey from being dragged.
  for (const x of [0.005, 0.995]) {
    area.paint(rectangle(x - 0.03, -0.1, x + 0.03, 1.1), { ...shade(0.62, 0.7) });
  }
  drawStains(area, 41, 16);
}

// The side of a plastic crate: a rim, bars, and dark holes between them.
export function paintCrate(area) {
  area.paint(ALL, { ...shade(0.9), roughness: 0.45 });
  const rows = [
    [0.1, 0.27],
    [0.33, 0.5],
    [0.56, 0.73]
  ];
  for (const [low, high] of rows) {
    for (let i = 0; i < 7; i++) {
      const left = 0.07 + i * 0.125;
      area.paint(rectangle(left, low, left + 0.095, high, 0.015), {
        colour: [20, 13, 10],
        roughness: 0.8,
        rise: -0.012,
        bevel: 0.012
      });
      // What is inside shows as something red at the bottom of the hole.
      area.paint(
        clip(
          circle(left + 0.05, low + 0.02, 0.05),
          rectangle(left, low, left + 0.095, high),
          0.008
        ),
        {
          colour: [92, 22, 12],
          roughness: 0.5
        }
      );
    }
  }
  area.paint(rectangle(0.36, 0.8, 0.64, 0.9, 0.03), { ...shade(0.08), rise: -0.012 });
  area.paint(rectangle(-0.1, 0.945, 1.1, 1.1), { ...shade(1), rise: 0.012, bevel: 0.02 });
  for (const x of [0.02, 0.98]) {
    area.paint(rectangle(x - 0.022, -0.1, x + 0.022, 1), { ...shade(1), rise: 0.01 });
  }
  drawStains(area, 43, 8);
}

// Tomatoes that fill a crate to the brim, each round and shiny.
export function paintProduce(area) {
  const random = createRandom(47);
  area.paint(ALL, { colour: [40, 12, 8], roughness: 0.8 });
  for (let row = 0; row < 7; row++) {
    for (let column = 0; column < 7; column++) {
      const x = (column + 0.5 + (row % 2 ? 0.25 : -0.25) + (random() - 0.5) * 0.3) / 7;
      const y = (row + 0.5 + (random() - 0.5) * 0.3) / 7;
      const size = 0.078 + 0.012 * random();
      const ripeness = random();
      const colour = [186 + 24 * ripeness, 64 - 40 * ripeness, 22];
      area.paint(circle(x, y, size), {
        colour: (atX, atY, away) =>
          colour.map(
            (value) => value * (0.35 + 0.65 * Math.min(1, -away / (size * 0.6)))
          ),
        roughness: 0.22,
        rise: (atX, atY) => 0.06 - 6 * ((atX - x) ** 2 + (atY - y) ** 2)
      });
      area.paint(circle(x + size * 0.15, y + size * 0.1, 0.012), {
        colour: [52, 78, 26],
        roughness: 0.8
      });
    }
  }
  // The rim of the crate stands out above them, and shades those beside it.
  const inside = rectangle(0.05, 0.05, 0.95, 0.95, 0.02);
  area.paint(edgeOf(inside, 0.07), { ...shade(0.1, 0.5) });
  area.paint(
    { bounds: null, distance: (x, y) => -inside.distance(x, y) },
    { ...shade(1), rise: 0.02, bevel: 0.02 }
  );
}

// A plastic sheet, from one hem to the other across the truck and from its front to its back. It keeps the creases
// of having been folded up.
export function paintTarpaulin(area) {
  const wrinkle = (x, y) =>
    0.006 * Math.sin(x * 31 + 5 * Math.sin(y * 6)) +
    0.005 * Math.sin(y * 27 + 4 * Math.sin(x * 9)) +
    0.003 * Math.sin((x + y) * 58 + 3 * Math.sin(x * 21));
  area.paint(ALL, {
    colour: BLACK,
    paintLeft: 0.94,
    roughness: 0.42,
    rise: wrinkle
  });
  for (const at of [0.25, 0.5, 0.75]) {
    for (const path of [
      [
        [at, -0.1],
        [at, 1.1]
      ],
      [
        [-0.1, at],
        [1.1, at]
      ]
    ]) {
      area.paint(line(path, 0.012), { ...shade(0.72, 0.7), roughness: 0.5, rise: 0.006 });
    }
  }
  area.paint(ALL, {
    colour: [150, 138, 116],
    roughness: 0.9,
    opacity: (x, y) => 0.16 + 6 * Math.max(0, -wrinkle(x, y) - 0.003)
  });
  // Hems with eyelets that the rope goes through.
  for (const x of [0.02, 0.98]) {
    area.paint(
      line(
        [
          [x, -0.1],
          [x, 1.1]
        ],
        0.04
      ),
      { ...shade(0.8), roughness: 0.5, rise: 0.004 }
    );
    for (let y = 0.06; y < 1; y += 0.126) {
      area.paint(circle(x, y, 0.013), {
        colour: [170, 172, 170],
        roughness: 0.35,
        metalness: 0.8
      });
      area.paint(circle(x, y, 0.006), { colour: [10, 10, 10], roughness: 0.9 });
    }
  }
}
