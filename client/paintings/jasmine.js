import { CatmullRomCurve3, Vector3 } from 'three';
import { createRandom } from '../../shared/random.js';

// Jasmine as a signwriter paints it with a brush. All sizes are in metres, for paintRegion of sheet.js.

const PETAL = '#f8f6ec';
const PETAL_SHADE = '#b9c6da';
const HEART = '#e8c34a';
const STEMS = ['#2f6f3c', '#79b765'];
const LEAVES = ['#4f9a4c', '#6bb05a', '#3f8646'];
const LEAF_RIB = '#a9d38b';

// A petal or leaf that points to the right from [0, 0].
function blade(context, length, width) {
  context.beginPath();
  context.moveTo(0, 0);
  context.bezierCurveTo(length * 0.3, width, length * 0.8, width * 0.8, length, 0);
  context.bezierCurveTo(length * 0.8, -width * 0.8, length * 0.3, -width, 0, 0);
  context.fill();
}

// Draws something of its own, turned by `angle` at a place.
function at(context, [x, y], angle, draw) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  draw();
  context.restore();
}

// Five petals round a yellow heart. `size` is how far they reach.
export function paintFlower(context, place, size, random) {
  const turn = random() * Math.PI;
  for (let i = 0; i < 5; i++) {
    const angle = turn + (i / 5) * Math.PI * 2 + (random() - 0.5) * 0.2;
    const length = size * (0.92 + random() * 0.16);
    at(context, place, angle, () => {
      context.fillStyle = PETAL_SHADE;
      blade(context, length, size * 0.42);
      context.fillStyle = PETAL;
      context.translate(size * 0.05, size * 0.045);
      blade(context, length * 0.93, size * 0.35);
      context.strokeStyle = PETAL_SHADE;
      context.lineWidth = size * 0.035;
      context.beginPath();
      context.moveTo(size * 0.2, 0);
      context.lineTo(length * 0.55, 0);
      context.stroke();
    });
  }
  context.fillStyle = HEART;
  context.beginPath();
  context.arc(...place, size * 0.15, 0, Math.PI * 2);
  context.fill();
}

function paintLeaf(context, place, angle, length, random) {
  at(context, place, angle, () => {
    context.fillStyle = LEAVES[Math.floor(random() * LEAVES.length)];
    blade(context, length, length * 0.27);
    context.strokeStyle = LEAF_RIB;
    context.lineWidth = length * 0.035;
    context.beginPath();
    context.moveTo(length * 0.08, 0);
    context.lineTo(length * 0.85, 0);
    context.stroke();
  });
}

// A closed flower on a short stalk.
function paintBud(context, place, angle, length) {
  at(context, place, angle, () => {
    context.fillStyle = STEMS[0];
    blade(context, length * 0.6, length * 0.09);
    context.translate(length * 0.45, 0);
    context.fillStyle = PETAL;
    blade(context, length * 0.6, length * 0.17);
  });
}

function drawStem(context, points, width) {
  STEMS.forEach((colour, i) => {
    context.strokeStyle = colour;
    context.lineWidth = width * (i === 0 ? 1 : 0.35);
    context.beginPath();
    points.forEach(({ x, y }, step) => context[step ? 'lineTo' : 'moveTo'](x, y));
    context.stroke();
  });
}

// A twig of jasmine along `points` [x, y], with a leaf every `leafEvery` metres on both sides in turn and a flower every
// `flowerEvery`, `size` large. `seed` decides how each one differs a little.
export function paintVine(
  context,
  points,
  { size = 0.034, leafEvery = 0.035, flowerEvery = 0.09, width = 0.007, seed = 1 } = {}
) {
  const random = createRandom(seed);
  const curve = new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0)));
  const length = curve.getLength();
  context.lineCap = 'round';
  drawStem(context, curve.getSpacedPoints(Math.ceil(length / 0.01)), width);
  const place = (distance, aside) => {
    const share = Math.min(1, distance / length);
    const { x, y } = curve.getPointAt(share);
    const along = curve.getTangentAt(share);
    const angle = Math.atan2(along.y, along.x);
    return { spot: [x - Math.sin(angle) * aside, y + Math.cos(angle) * aside], angle };
  };
  for (let i = 0, along = leafEvery / 2; along < length; i++, along += leafEvery) {
    const side = i % 2 ? 1 : -1;
    const { spot, angle } = place(along, 0);
    const turned = angle + side * (0.7 + random() * 0.5);
    if (i % 5 === 3) paintBud(context, spot, turned, size * 1.5);
    else paintLeaf(context, spot, turned, size * (1.25 + random() * 0.4), random);
  }
  for (let i = 0, along = flowerEvery / 2; along < length; i++, along += flowerEvery) {
    const aside = (i % 2 ? -1 : 1) * size * (0.25 + random() * 0.35);
    paintFlower(
      context,
      place(along, aside).spot,
      size * (0.85 + random() * 0.35),
      random
    );
  }
}
