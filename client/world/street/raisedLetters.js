import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SIGN_FONT } from '../../signwriting.js';

// Letters are drawn this high, in pixels, and their outlines followed.
const DRAWN_SIZE = 150;
const MARGIN = 6;
// How dark a pixel has to be to belong to a letter, from 0 to 255.
const EDGE = 128;
// Pixels that an outline may be off, so that straight strokes need few triangles.
const TOLERANCE = 0.45;
// Letters are cut into upright slices this wide, in metres, so that they can follow a round wall.
const SLICE = 0.3;

const [TOP, RIGHT, BOTTOM, LEFT] = [0, 1, 2, 3];
// Where an outline runs through a square of four pixels, as pairs of the edges where it comes in and goes out, with the
// letter on its left. The number is 8 for a dark pixel at the top left, 4 top right, 2 bottom right and 1 bottom left.
const CROSSINGS = [
  [],
  [[BOTTOM, LEFT]],
  [[RIGHT, BOTTOM]],
  [[RIGHT, LEFT]],
  [[TOP, RIGHT]],
  [
    [TOP, RIGHT],
    [BOTTOM, LEFT]
  ],
  [[TOP, BOTTOM]],
  [[TOP, LEFT]],
  [[LEFT, TOP]],
  [[BOTTOM, TOP]],
  [
    [LEFT, TOP],
    [RIGHT, BOTTOM]
  ],
  [[RIGHT, TOP]],
  [[LEFT, RIGHT]],
  [[BOTTOM, RIGHT]],
  [[LEFT, BOTTOM]],
  []
];

// Draws the text and returns how dark each pixel is, or null where nothing can be drawn, as in the tests.
function drawLetters(text) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const setFont = () => (context.font = `bold ${DRAWN_SIZE}px ${SIGN_FONT}`);
  setFont();
  const { width: textWidth = 0 } = context.measureText(text);
  const width = Math.ceil(textWidth) + MARGIN * 2;
  const height = Math.ceil(DRAWN_SIZE * 1.6);
  const baseline = Math.round(DRAWN_SIZE * 1.1);
  canvas.width = width;
  canvas.height = height;
  setFont();
  context.fillText(text, MARGIN, baseline);
  const { data } = context.getImageData(0, 0, width, height);
  if (!data) return null;
  return { width, height, baseline, getInk: (x, y) => data[(y * width + x) * 4 + 3] };
}

// The outlines of all dark places between two columns, as closed lists of [x, y] in pixels.
function traceOutlines({ height, getInk }, from, to) {
  const inkAt = (x, y) => (x < from || x > to || y < 0 || y >= height ? 0 : getInk(x, y));
  // Every place where an outline goes from one square to the next has a number, and leads to the next place.
  const next = new Map();
  const places = new Map();
  const columns = to - from + 3;
  for (let y = -1; y < height; y++) {
    for (let x = from - 1; x <= to; x++) {
      const inks = [inkAt(x, y), inkAt(x + 1, y), inkAt(x + 1, y + 1), inkAt(x, y + 1)];
      const kind = inks.reduce((sum, ink) => sum * 2 + (ink >= EDGE ? 1 : 0), 0);
      if (kind === 0 || kind === 15) continue;
      const share = (start, end) => (EDGE - start) / (end - start);
      const square = ((y + 1) * columns + x - from + 1) * 2;
      const describe = (edge) => {
        if (edge === TOP) return [square, x + share(inks[0], inks[1]), y];
        if (edge === BOTTOM)
          return [square + columns * 2, x + share(inks[3], inks[2]), y + 1];
        if (edge === LEFT) return [square + 1, x, y + share(inks[0], inks[3])];
        return [square + 3, x + 1, y + share(inks[1], inks[2])];
      };
      for (const [start, end] of CROSSINGS[kind]) {
        const [startKey, ...startPlace] = describe(start);
        const [endKey] = describe(end);
        next.set(startKey, endKey);
        places.set(startKey, startPlace);
      }
    }
  }
  const outlines = [];
  while (next.size > 0) {
    const outline = [];
    let key = next.keys().next().value;
    while (next.has(key)) {
      outline.push(places.get(key));
      const following = next.get(key);
      next.delete(key);
      key = following;
    }
    outlines.push(outline);
  }
  return outlines;
}

// How far a point is from the line between two others.
function getDistance([x, y], [fromX, fromY], [toX, toY]) {
  const [dx, dy] = [toX - fromX, toY - fromY];
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(x - fromX, y - fromY);
  return Math.abs((x - fromX) * dy - (y - fromY) * dx) / length;
}

// Leaves out the points of a line that are hardly beside the straight way.
function simplify(points) {
  if (points.length < 3) return points;
  let farthest = 0;
  let most = TOLERANCE;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = getDistance(points[i], points[0], points.at(-1));
    if (distance > most) [farthest, most] = [i, distance];
  }
  if (farthest === 0) return [points[0], points.at(-1)];
  return [
    ...simplify(points.slice(0, farthest + 1)).slice(0, -1),
    ...simplify(points.slice(farthest))
  ];
}

// Leaves out points of a closed outline.
function simplifyOutline(outline) {
  const half = Math.floor(outline.length / 2);
  return [
    ...simplify(outline.slice(0, half + 1)).slice(0, -1),
    ...simplify([...outline.slice(half), outline[0]]).slice(0, -1)
  ];
}

// Puts holes into the outlines round them. Holes run the other way round.
function createShapes(outlines) {
  const toPoints = (outline) => outline.map(([x, y]) => new THREE.Vector2(x, y));
  const all = outlines.filter((outline) => outline.length > 2).map(toPoints);
  const isHole = (points) => THREE.ShapeUtils.area(points) < 0;
  const shapes = all
    .filter((points) => !isHole(points))
    .map((points) => ({ points, shape: new THREE.Shape(points) }));
  const isInside = ({ x, y }, points) =>
    points.reduce((inside, point, i) => {
      const before = points.at(i - 1);
      const isCrossed =
        point.y > y !== before.y > y &&
        x < ((before.x - point.x) * (y - point.y)) / (before.y - point.y) + point.x;
      return isCrossed ? !inside : inside;
    }, false);
  for (const hole of all.filter(isHole)) {
    const around = shapes.find(({ points }) => isInside(hole[0], points));
    around?.shape.holes.push(new THREE.Path(hole));
  }
  return shapes.map(({ shape }) => shape);
}

// The shapes of all dark places between two columns of a drawing, in pixels with y going up. `drawing` is
// { height, getInk } with how dark the pixel at (x, y) is, from 0 to 255.
export function traceShapes(drawing, from, to) {
  return createShapes(
    traceOutlines(drawing, from, to).map((outline) =>
      simplifyOutline(outline).map(([x, y]) => [x, -y])
    )
  );
}

// Solid letters in the sign font of the game, facing +z, in the middle of x and with their baseline at 0. `size` is that
// of the font and `depth` how far they stand out, in metres. Returns null in the tests, which have no canvas.
export function createRaisedText(text, { size, depth }) {
  const drawing = drawLetters(text);
  if (!drawing) return null;
  const { width, baseline } = drawing;
  const scale = size / DRAWN_SIZE;
  const slice = Math.round(SLICE / scale);
  const solid = [];
  for (let from = 0; from < width - 1; from += slice) {
    for (const shape of traceShapes(drawing, from, Math.min(from + slice, width - 1))) {
      solid.push(
        new THREE.ExtrudeGeometry(shape, { depth: depth / scale, bevelEnabled: false })
      );
    }
  }
  if (solid.length === 0) {
    console.error(`The raised letters of "${text}" could not be drawn.`);
    return null;
  }
  return mergeGeometries(solid)
    .translate(-width / 2, baseline, 0)
    .scale(scale, scale, scale);
}
