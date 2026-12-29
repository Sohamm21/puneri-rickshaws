import { easeBetween } from '../../../shared/math.js';
import { dirtyBottom } from '../street/carPaints.js';
import { circle, line, polygon, rectangle } from '../street/paintBoard.js';
import { layOutText } from '../street/platePaint.js';
import { BED, BED_RIBS, RIM, SWAGES } from './tempoShape.js';
import { drawRustStreak, drawScratches } from './tempoWear.js';

const RED = { colour: [158, 24, 20], roughness: 0.5 };
const YELLOW = { colour: [238, 178, 22], roughness: 0.5 };
const GREEN = { colour: [24, 104, 58], roughness: 0.5 };
const WHITE = { colour: [232, 230, 220], roughness: 0.5 };
const SHADOW = { colour: [0, 0, 0], roughness: 0.7 };
const STEEL = { colour: [150, 151, 150], roughness: 0.5, metalness: 0.55 };
const DARK_STEEL = { colour: [70, 69, 67], roughness: 0.7, metalness: 0.4 };
const TAPE_RED = { colour: [186, 16, 18], roughness: 0.25 };
const TAPE_YELLOW = { colour: [232, 186, 20], roughness: 0.25 };
const TAPE_WHITE = { colour: [226, 228, 226], roughness: 0.25 };

// How far from the middle of a rib the folds begin, and where they are at their full depth. The painted frame lies
// on flat steel beside them, so that its lines stay straight.
export const FOLD_ENDS = [0.085, 0.115];

// How far a wall is pressed in at a place along the truck and a height, by the folds in it.
export function getSwage(z, y) {
  const { heights, width, depth } = SWAGES;
  const away = Math.min(...heights.map((at) => Math.abs(y - at)));
  const across = easeBetween(0, width * 0.3, width / 2 - away);
  const toRib = Math.min(...BED_RIBS.map((rib) => Math.abs(z - rib)));
  return -depth * across * easeBetween(...FOLD_ENDS, toRib);
}

// A frame of two painted lines, `inset` metres inside the corners.
function drawBorder(area, [left, bottom, right, top]) {
  for (const [paint, inset, width] of [
    [RED, 0.016, 0.013],
    [YELLOW, 0.029, 0.007]
  ]) {
    const [x, y, endX, endY] = [left + inset, bottom + inset, right - inset, top - inset];
    const corners = [
      [x, y],
      [endX, y],
      [endX, endY],
      [x, endY],
      [x, y]
    ];
    area.paint(line(corners, width), paint);
  }
}

// A flower of six petals between two leaves, as sign painters put on every panel.
function drawFlower(area, x, y, size) {
  for (const side of [-1, 1]) {
    area.paint(
      polygon(
        [
          [x + side * size * 0.7, y],
          [x + side * size * 1.7, y + size * 0.45],
          [x + side * size * 2.7, y],
          [x + side * size * 1.7, y - size * 0.45]
        ],
        size * 0.4
      ),
      GREEN
    );
  }
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    area.paint(
      circle(
        x + Math.cos(angle) * size * 0.6,
        y + Math.sin(angle) * size * 0.6,
        size * 0.42
      ),
      RED
    );
  }
  area.paint(circle(x, y, size * 0.42), YELLOW);
}

// One wall along the open back, which both sides use.
export function paintBedSide(area) {
  const { bottom, top } = BED;
  area.shape(getSwage);
  for (let i = 0; i < BED_RIBS.length - 1; i++) {
    const [from, to] = [BED_RIBS[i] + 0.03, BED_RIBS[i + 1] - 0.03];
    drawBorder(area, [from, bottom + 0.055, to, top]);
    drawFlower(area, (from + to) / 2, 0.845, 0.031);
  }
  // Strips that shine back in head lamps, as the law asks for.
  for (let i = 0; i < BED_RIBS.length - 1; i++) {
    const middle = (BED_RIBS[i] + BED_RIBS[i + 1]) / 2;
    for (const z of [middle - 0.21, middle + 0.03]) {
      area.paint(rectangle(z, bottom + 0.012, z + 0.18, bottom + 0.042), TAPE_YELLOW);
    }
  }
  dirtyBottom(area, bottom - 0.1);
  for (const [i, z] of BED_RIBS.entries()) {
    // The shade beside a rib.
    area.paint(rectangle(z - 0.036, bottom, z + 0.036, top), {
      ...SHADOW,
      opacity: 0.35
    });
    drawRustStreak(area, [z + (i % 2 ? 0.034 : -0.034), 0.8 + 0.04 * (i % 3)], 0.15);
  }
  drawScratches(area, {
    seed: 11,
    count: 44,
    bounds: [-0.42, 0.64, 1.8, 0.99],
    size: 0.09
  });
  // The top edge is worn down to the steel by years of loading.
  drawScratches(area, {
    seed: 17,
    count: 60,
    bounds: [-0.42, 0.984, 1.8, 1.0],
    size: 0.12
  });
}

// Letters of a sign painter: a dark shadow below thick strokes, from the middle [x, y] outwards.
function drawWord(area, text, { at: [x, y], letter, stroke, paint }) {
  const { strokes } = layOutText(text, letter);
  for (const [style, away] of [
    [SHADOW, 0.007],
    [paint, 0]
  ]) {
    for (const path of strokes) {
      area.paint(
        line(
          path.map(([atX, atY]) => [x + atX + away, y + atY - away]),
          stroke
        ),
        style
      );
    }
  }
}

// The board at the back that drops down, with the words that every truck in India asks to be hooted at with.
export function paintTailBoard(area) {
  const { bottom, top, side } = BED;
  drawBorder(area, [-side + 0.03, bottom + 0.02, side - 0.03, top]);
  area.paint(rectangle(-0.655, 0.69, 0.655, 0.945, 0.02), RED);
  const lettering = { width: 0.066, height: 0.1, gap: 0.031, space: 0.05 };
  drawWord(area, 'HORN', {
    at: [-0.425, 0.818],
    letter: lettering,
    stroke: 0.021,
    paint: YELLOW
  });
  drawWord(area, 'PLEASE', {
    at: [0.395, 0.818],
    letter: { ...lettering, width: 0.05, gap: 0.027 },
    stroke: 0.019,
    paint: YELLOW
  });
  area.paint(circle(-0.035, 0.818, 0.112), YELLOW);
  area.paint(circle(-0.035, 0.818, 0.1), GREEN);
  drawWord(area, 'OK', {
    at: [-0.035, 0.818],
    letter: { ...lettering, width: 0.05 },
    stroke: 0.019,
    paint: WHITE
  });
  dirtyBottom(area, bottom - 0.1);
  drawRustStreak(area, [-0.5, 0.75], 0.11);
  drawRustStreak(area, [0.53, 0.74], 0.1);
  drawScratches(area, {
    seed: 23,
    count: 44,
    bounds: [-0.7, 0.64, 0.65, 0.99],
    size: 0.08
  });
  drawScratches(area, {
    seed: 29,
    count: 40,
    bounds: [-0.7, 0.984, 0.62, 1.0],
    size: 0.12
  });
}

// Red and white strips on the bar that keeps cars from sliding under, from 0 to 1.
export function paintTape(area) {
  for (let i = 0; i < 6; i++) {
    area.paint(rectangle(i / 6, 0, (i + 1) / 6, 1), i % 2 ? TAPE_WHITE : TAPE_RED);
  }
  area.paint(rectangle(-0.1, -0.1, 1.1, 1.1), {
    colour: [92, 78, 60],
    roughness: 0.9,
    opacity: 0.18
  });
}

// The floor of the open back: worn chequered steel, from 0 to 1.
export function paintFloor(area) {
  area.paint(rectangle(-0.1, -0.1, 1.1, 1.1), {
    colour: (x, y) => {
      const shade = 84 + 14 * Math.sin(x * 9) * Math.sin(y * 7);
      return [shade, shade * 0.93, shade * 0.84];
    },
    roughness: 0.8,
    metalness: 0.2
  });
}

// Turns a place in the slice of a wheel, as [round, out from the middle], into one beside the middle of a hole.
const roundWheel = (measure) => ({
  bounds: null,
  distance(x, radius) {
    const angle = (x / RIM.slice) * (Math.PI / RIM.holes);
    return measure(Math.sin(angle) * radius, Math.cos(angle) * radius);
  }
});

// Half the way from one hole of a steel wheel to the next.
export function paintSteelWheel(area) {
  const { radius, holes } = RIM;
  const disc = (size) => ({ bounds: null, distance: (x, y) => y - size });
  const ring = (from, to) => ({
    bounds: null,
    distance: (x, y) => Math.max(from - y, y - to)
  });
  area.paint(disc(1), STEEL);
  area.paint(disc(radius - 0.012), { ...STEEL, rise: -0.006, bevel: 0.008 });
  area.paint(ring(radius - 0.034, radius - 0.028), { ...SHADOW, opacity: 0.7 });
  const hole = roundWheel((x, y) => Math.hypot(x / 1.25, y - 0.104) - 0.0135);
  area.paint(
    roundWheel((x, y) => Math.hypot(x / 1.25, y - 0.104) - 0.017),
    DARK_STEEL
  );
  area.paint(hole, { colour: [6, 6, 7], roughness: 0.95, rise: -0.008 });
  // The nuts sit between the holes.
  const turn = Math.PI / holes;
  area.paint(
    roundWheel(
      (x, y) =>
        Math.hypot(x - Math.sin(turn) * 0.068, y - Math.cos(turn) * 0.068) - 0.0085
    ),
    { ...DARK_STEEL, colour: [44, 40, 36], rise: 0.006 }
  );
  area.paint(ring(0.04, 0.045), { ...SHADOW, opacity: 0.6 });
  // Brake dust and mud.
  area.paint(disc(1), {
    colour: [96, 76, 54],
    roughness: 0.95,
    opacity: (x, y) => 0.18 + 0.3 * Math.max(0, 1 - Math.abs(y - 0.13) / 0.04)
  });
}
