import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';

const SIZE = 512;
const MIDDLE = SIZE / 2;
const ANISOTROPY = 4;
// The middle of every picture is plain wood, so a whole tree far away can use one material.
export const WOOD_COLOUR = 0x6b5a48;
const WOOD_STYLE = '#6b5a48';
const WOOD_RADIUS = 7;

function draw(context, x, y, length, width, angle) {
  context.beginPath();
  context.ellipse(x, y, length, width, angle, 0, Math.PI * 2);
  context.fill();
}

// Points along a thin twig that curves outwards from the middle, as { x, y, angle, along }.
function growTwig(startAngle, count, random) {
  const length = SIZE * (0.27 + random() * 0.15);
  const bend = (random() - 0.5) * 1.3;
  let x = MIDDLE;
  let y = MIDDLE;
  return Array.from({ length: count }, (_, i) => {
    const along = (i + 1) / count;
    const angle = startAngle + bend * along;
    x += (Math.cos(angle) * length) / count;
    y += (Math.sin(angle) * length) / count;
    return { x, y, angle, along };
  });
}

function drawTwig(context, points) {
  context.strokeStyle = WOOD_STYLE;
  context.lineWidth = 2.5;
  context.beginPath();
  context.moveTo(MIDDLE, MIDDLE);
  for (const { x, y } of points) context.lineTo(x, y);
  context.stroke();
}

// One feathery leaf: a stalk with pairs of side stalks, each with two rows of tiny leaflets.
function drawFrond(context, { x, y }, angle, length, random) {
  const hue = 78 + random() * 24;
  const lightness = 13 + random() * 15;
  const pairs = 5;
  for (let pair = 1; pair <= pairs; pair++) {
    const reach = (pair / pairs) * length;
    const stalkX = x + Math.cos(angle) * reach;
    const stalkY = y + Math.sin(angle) * reach;
    const pinnaLength = length * lerp(0.5, 0.34, pair / pairs);
    for (const side of [-1, 1]) {
      const pinna = angle + side * 0.95;
      context.fillStyle = `hsl(${hue}, ${34 + random() * 12}%, ${lightness + random() * 6}%)`;
      for (let leaflet = 1; leaflet <= 5; leaflet++) {
        const out = (leaflet / 5) * pinnaLength;
        for (const row of [-1, 1]) {
          const leafAngle = pinna + row * 1.1;
          draw(
            context,
            stalkX + Math.cos(pinna) * out + Math.cos(leafAngle) * 3.4,
            stalkY + Math.sin(pinna) * out + Math.sin(leafAngle) * 3.4,
            3.8,
            1.9,
            leafAngle
          );
        }
      }
    }
  }
}

// Starts a picture with several twigs spread around the middle, and calls `addLeaf` with the
// point, the side and how far out it is for each leaf along them.
function createSpray({ seed, twigs, leavesPerTwig }, addLeaf) {
  const random = createRandom(seed);
  const texture = createCanvasTexture(SIZE, SIZE, (context) => {
    for (let twig = 0; twig < twigs; twig++) {
      const angle = ((twig + random() * 0.7) / twigs) * Math.PI * 2;
      const points = growTwig(angle, leavesPerTwig, random);
      drawTwig(context, points);
      points.forEach((point, i) => addLeaf(context, point, i % 2 === 0 ? 1 : -1, random));
    }
    context.fillStyle = WOOD_STYLE;
    draw(context, MIDDLE, MIDDLE, WOOD_RADIUS, WOOD_RADIUS, 0);
  });
  texture.anisotropy = ANISOTROPY;
  return texture;
}

// Fine feathery leaves, as on rain trees and gulmohars.
export function createFeatherTexture() {
  return createSpray(
    { seed: 5, twigs: 8, leavesPerTwig: 11 },
    (context, point, side, random) => {
      const angle = point.angle + side * (0.5 + random() * 0.7);
      drawFrond(context, point, angle, 36 + random() * 20, random);
    }
  );
}

let leafTexture = null;

// Small oval leaves, as on banyans, hedges and pot plants. Everything with them shares one picture.
export function createLeafTexture() {
  leafTexture ??= createSpray(
    { seed: 6, twigs: 13, leavesPerTwig: 34 },
    (context, point, side, random) => {
      const angle = point.angle + side * (0.6 + random() * 0.7);
      const reach = 8 + random() * 16;
      context.fillStyle = `hsl(${84 + random() * 24}, ${28 + random() * 14}%, ${11 + random() * 17}%)`;
      draw(
        context,
        point.x + Math.cos(angle) * reach,
        point.y + Math.sin(angle) * reach,
        8 + random() * 4,
        4 + random() * 2,
        angle
      );
    }
  );
  return leafTexture;
}
