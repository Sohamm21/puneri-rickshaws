import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';

const SEED = 91;
const TILE = 512;
// Dried gutka: orange and brown like rust, never the red of blood. The dark ones are rare.
const WASH = '176,106,48';
const STREAKS = ['176,100,42', '158,86,36', '190,118,58', '136,76,36', '168,106,60'];
const DARK = '78,36,24';

// A soft patch without an edge.
function drawCloud(context, x, y, radius, strength) {
  const cloud = context.createRadialGradient(x, y, 0, x, y, radius);
  cloud.addColorStop(0, `rgba(${WASH},${strength})`);
  cloud.addColorStop(1, `rgba(${WASH},0)`);
  context.fillStyle = cloud;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// One drop that hit the wall at an angle and was drawn out into a line. It starts blunt at the
// top and ends in a point. `lean` is how far it is turned away from upright.
function drawStreak(context, { x, y, length, width, lean, colour, strength }) {
  context.save();
  context.translate(x, y);
  context.rotate(lean);
  context.fillStyle = `rgba(${colour},${strength})`;
  context.beginPath();
  context.moveTo(-width / 2, 0);
  context.quadraticCurveTo(0, -width, width / 2, 0);
  context.quadraticCurveTo(width / 2, length * 0.5, 0, length);
  context.quadraticCurveTo(-width / 2, length * 0.5, -width / 2, 0);
  context.fill();
  context.restore();
}

// Takes away whatever comes close to the edges of the tile given as [fromX, fromY, toX, toY], so
// that the patch never ends in a straight line.
function fadeOut(context, [fromX, fromY, toX, toY]) {
  const fade = context.createLinearGradient(fromX, fromY, toX, toY);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  context.save();
  context.globalCompositeOperation = 'destination-in';
  context.fillStyle = fade;
  context.fillRect(0, 0, TILE, TILE);
  context.restore();
}

// Years of spitting beside a corner, which is at the left of the tile. The ground is at the
// bottom, and it is thickest where the two meet.
function drawCorner(context, random) {
  for (let i = 0; i < 46; i++) {
    const x = random() ** 1.9 * TILE * 0.75;
    const y = TILE * (1 - random() ** 1.4 * 0.75);
    drawCloud(context, x, y, 40 + random() * 90, 0.1 + random() * 0.12);
  }
  for (let i = 0; i < 1000; i++) {
    const across = random() ** 1.7;
    const up = random() ** 1.35;
    const nearness = 1 - Math.max(across, up);
    drawStreak(context, {
      x: across * TILE,
      y: TILE * (1 - up) - 10,
      length: 8 + random() ** 2 * 62,
      width: 1.5 + random() ** 3 * 7,
      // Thrown from the open side, so they lean towards the corner on their way down.
      lean: 0.12 + across * 0.45 + (random() - 0.5) * 0.3,
      colour: STREAKS[Math.floor(random() * STREAKS.length)],
      strength: lerp(0.2, 0.5, nearness) + random() * 0.2
    });
  }
  for (let i = 0; i < 5; i++) {
    drawStreak(context, {
      x: 30 + random() * TILE * 0.4,
      y: TILE * (0.35 + random() * 0.3),
      length: 60 + random() * 90,
      width: 9 + random() * 12,
      lean: 0.1 + random() * 0.25,
      colour: i < 1 ? DARK : STREAKS[i % STREAKS.length],
      strength: 0.35
    });
  }
  fadeOut(context, [TILE * 0.45, 0, TILE, 0]);
  fadeOut(context, [0, TILE * 0.45, 0, 0]);
}

// One old spit on its own, thrown sideways: a pale smear with a fan of streaks around it.
function drawSpit(context, random) {
  const middle = TILE / 2;
  for (let i = 0; i < 12; i++) {
    const x = middle + (random() - 0.5) * 190;
    drawCloud(context, x, middle + (random() - 0.5) * 150, 40 + random() * 50, 0.14);
  }
  for (let i = 0; i < 190; i++) {
    const reach = random() ** 1.4 * 190;
    const angle = random() * Math.PI * 2;
    drawStreak(context, {
      x: middle + Math.cos(angle) * reach,
      y: middle - 30 + Math.sin(angle) * reach * 0.75,
      length: 12 + random() ** 2 * 90,
      width: 3 + random() ** 2 * 12,
      lean: 0.4 + (random() - 0.5) * 0.35,
      colour: STREAKS[Math.floor(random() * STREAKS.length)],
      strength: lerp(0.45, 0.2, reach / 190)
    });
  }
}

const PICTURES = [drawCorner, drawCorner, drawSpit, drawSpit];

// The pictures of dried gutka side by side: two for corners, then two of a single spit.
export function createGutkaTexture() {
  const texture = createCanvasTexture(PICTURES.length * TILE, TILE, (context) => {
    // Nearly clear, but it stops edges from turning black far away.
    context.fillStyle = `rgba(${WASH},0.012)`;
    context.fillRect(0, 0, PICTURES.length * TILE, TILE);
    PICTURES.forEach((draw, i) => {
      // Drawn on its own first, so that it stays within its tile.
      const tile = document.createElement('canvas');
      tile.width = TILE;
      tile.height = TILE;
      draw(tile.getContext('2d'), createRandom(SEED + i));
      context.drawImage(tile, i * TILE, 0);
    });
  });
  texture.anisotropy = 8;
  return texture;
}

// Turns a place on one of the two pictures of a kind, from 0 to 1 across and up, into one on the
// whole texture.
export function findOnGutka(kind, variant, across, up) {
  const column = (kind === 'corner' ? 0 : 2) + variant;
  return [(column + lerp(0.005, 0.995, across)) / PICTURES.length, up];
}
