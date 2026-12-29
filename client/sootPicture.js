import { createRandom } from '../shared/random.js';

const SEED = 58;
// Soft blots, as shares of the width: `edge` ones gather round the sides and `far` ones lie anywhere.
const EDGE = { count: 70, radius: [0.09, 0.2], strength: [0.16, 0.34] };
const FAR = { count: 46, radius: [0.05, 0.13], strength: [0.1, 0.3] };
const SPECKS = { count: 260, radius: [0.0008, 0.0035], strength: [0.35, 0.9] };
// What a wiper or a sleeve has cleared a little: arcs round a point below the picture.
const WIPED = { x: 0.52, y: 1.18, radii: [0.5, 0.92], strokes: 26, strength: 0.09 };
const FILM = 0.34;

const paint = (alpha) => `rgba(14, 12, 10, ${alpha})`;

// A blot that is darkest in the middle.
function drawBlot(context, x, y, radius, alpha) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, paint(alpha));
  gradient.addColorStop(0.55, paint(alpha * 0.6));
  gradient.addColorStop(1, paint(0));
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Evens out the fine grid that browsers put into faint gradients, by drawing the picture small and large again.
function smooth(context, width, height) {
  const small = document.createElement('canvas');
  const size = [width / 4, height / 4];
  [small.width, small.height] = size;
  small.getContext('2d').drawImage(context.canvas, 0, 0, ...size);
  context.clearRect(0, 0, width, height);
  context.drawImage(small, 0, 0, ...size, 0, 0, width, height);
}

// Black soot on glass, thickest round the edges. The road stays half visible through it.
export function drawSoot(context, width, height) {
  const random = createRandom(SEED);
  const between = ([least, most]) => least + (most - least) * random();
  context.fillStyle = paint(FILM);
  context.fillRect(0, 0, width, height);
  for (let i = 0; i < EDGE.count; i++) {
    const angle = random() * Math.PI * 2;
    const away = 0.44 + random() * 0.14;
    const [x, y] = [0.5 + Math.cos(angle) * away, 0.5 + Math.sin(angle) * away];
    drawBlot(
      context,
      x * width,
      y * height,
      between(EDGE.radius) * width,
      between(EDGE.strength)
    );
  }
  for (let i = 0; i < FAR.count; i++) {
    drawBlot(
      context,
      random() * width,
      random() * height,
      between(FAR.radius) * width,
      between(FAR.strength)
    );
  }
  context.globalCompositeOperation = 'destination-out';
  context.lineWidth = width * 0.016;
  for (let i = 0; i < WIPED.strokes; i++) {
    context.strokeStyle = `rgba(0, 0, 0, ${WIPED.strength * (0.4 + random())})`;
    context.beginPath();
    const radius = between(WIPED.radii) * height;
    context.arc(
      WIPED.x * width,
      WIPED.y * height,
      radius,
      Math.PI * 1.17,
      Math.PI * 1.83
    );
    context.stroke();
  }
  context.globalCompositeOperation = 'source-over';
  smooth(context, width, height);
  for (let i = 0; i < SPECKS.count; i++) {
    context.fillStyle = paint(between(SPECKS.strength));
    context.beginPath();
    const place = [random() * width, random() * height];
    context.arc(...place, between(SPECKS.radius) * width, 0, Math.PI * 2);
    context.fill();
  }
}
