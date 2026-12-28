import { createCanvasTexture } from '../../canvasTexture.js';
import { FONT } from '../../world/street/signAtlas.js';

const WIDTH = 1024;
const INK = '#c3202a';
// "Drive slowly. This is a lane, not an airport. (Or you will be honoured with a coconut.)"
const LINES = [
  { text: 'गाडी हळू चालवा', y: 160, size: 142, widest: 860 },
  { text: 'विमानतळ नसून गल्ली आहे', y: 300, size: 100, widest: 880 },
  { text: '(नाहीतर नारळ देऊन सत्कार करण्यात येईल)', y: 414, size: 76, widest: 950 }
];
const COCONUT = { x: WIDTH / 2, y: 548, radius: 78 };

// A coconut without its husk: brown and round, with fibres and its three dark eyes.
function drawCoconut(context) {
  const { x, y, radius } = COCONUT;
  const shell = context.createRadialGradient(
    x - radius * 0.35,
    y - radius * 0.4,
    radius * 0.1,
    x,
    y,
    radius
  );
  shell.addColorStop(0, '#b98a63');
  shell.addColorStop(0.6, '#8d5c3c');
  shell.addColorStop(1, '#5a3722');
  context.fillStyle = shell;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(60,34,18,0.4)';
  context.lineWidth = 2.5;
  for (let i = -4; i <= 4; i++) {
    context.beginPath();
    context.ellipse(x, y, (Math.abs(i) / 4.5) * radius, radius, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.fillStyle = '#2e1a10';
  for (const [right, down] of [
    [-0.24, -0.3],
    [0.24, -0.3],
    [0, 0.08]
  ]) {
    context.beginPath();
    context.arc(x + right * radius, y + down * radius, radius * 0.11, 0, Math.PI * 2);
    context.fill();
  }
}

// Water stains and dust, so that the banner looks as if it has hung there for some years.
function drawAge(context, height) {
  const dust = context.createLinearGradient(0, 0, 0, height);
  dust.addColorStop(0, 'rgba(120,104,78,0.16)');
  dust.addColorStop(0.2, 'rgba(120,104,78,0)');
  dust.addColorStop(0.75, 'rgba(120,104,78,0)');
  dust.addColorStop(1, 'rgba(110,92,64,0.28)');
  context.fillStyle = dust;
  context.fillRect(0, 0, WIDTH, height);
}

// The printed banner of the lane that is not an airport. `aspect` is its width over its height.
export function createLanePatiTexture(aspect) {
  const height = Math.round(WIDTH / aspect);
  const texture = createCanvasTexture(WIDTH, height, (context) => {
    context.fillStyle = '#ece9e2';
    context.fillRect(0, 0, WIDTH, height);
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillStyle = INK;
    for (const { text, y, size, widest } of LINES) {
      context.font = `bold ${size}px ${FONT}`;
      context.fillText(text, WIDTH / 2, y, widest);
    }
    drawCoconut(context);
    drawAge(context, height);
  });
  texture.anisotropy = 8;
  return texture;
}
