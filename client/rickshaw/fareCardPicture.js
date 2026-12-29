import { createCanvasTexture } from '../canvasTexture.js';
import { FONT } from '../world/street/signAtlas.js';
import back from '../ui/landing/rickshaw/back.svg';
import driver from '../ui/landing/rickshaw/driver.svg';
import front from '../ui/landing/rickshaw/front.svg';
import gesture from '../ui/landing/rickshaw/gesture.svg';
import middle from '../ui/landing/rickshaw/middle.svg';
import scarf from '../ui/landing/rickshaw/scarf.svg';
import side from '../ui/landing/rickshaw/side.svg';
import spokes from '../ui/landing/rickshaw/spokes.svg';

const SIZE = { width: 768, height: 1024 };
// Whatever app somebody came with. No real names, only the usual colours of such cards.
const TABS = [
  { name: 'हे ॲप', back: '#17181a', ink: '#ffffff' },
  { name: 'ते ॲप', back: '#c9d63a', ink: '#17181a' },
  { name: 'कुठलेही ॲप', back: '#f2b21c', ink: '#17181a' }
];
const LINES = [
  { text: 'ॲप कोणतेही असो,', y: 250, size: 74, colour: '#b3202c' },
  { text: 'भाडे मीटरप्रमाणेच!', y: 336, size: 74, colour: '#b3202c' },
  { text: 'ऐप कोई भी हो, किराया मीटर से ही लगेगा.', y: 420, size: 38, colour: '#24407c' },
  {
    text: 'Any app you like. The fare goes by the meter.',
    y: 474,
    size: 32,
    colour: '#222'
  }
];
// The rickshaw of the landing page, whose parts lie on top of each other. Wheels are turned like in index.html, with
// `at` in shares of the picture.
const ART = { width: 1080, height: 800 };
const WHEEL = 120;
const LAYERS = [
  { url: back },
  { url: spokes, at: [0.5233, 0.7299], turn: [-0.4903, 0.0942, -0.1552, -0.6642] },
  { url: middle },
  { url: spokes, at: [0.2009, 0.798], turn: [-0.6765, 0.1063, -0.1942, -0.9575] },
  { url: side },
  { url: spokes, at: [0.7621, 0.6413], turn: [-0.4883, 0.0862, -0.2003, -0.7777] },
  { url: driver },
  { url: scarf },
  { url: gesture },
  { url: front }
];

// Text in the middle of (x, y).
function write(context, { text, x = SIZE.width / 2, y, size, colour, maxWidth = 690 }) {
  context.font = `bold ${size}px ${FONT}`;
  context.fillStyle = colour;
  context.fillText(text, x, y, maxWidth);
}

// The three coloured fields along the top.
function drawTabs(context) {
  const width = (SIZE.width - 64) / TABS.length;
  TABS.forEach(({ name, back: field, ink }, i) => {
    const left = 32 + i * width;
    context.fillStyle = field;
    context.fillRect(left, 56, width, 128);
    const middleX = left + width / 2;
    const maxWidth = width - 16;
    write(context, { text: name, x: middleX, y: 102, size: 50, colour: ink, maxWidth });
    write(context, { text: 'auto', x: middleX, y: 152, size: 42, colour: ink, maxWidth });
  });
}

// The fare meter beside the rickshaw, with its red numbers.
function drawMeter(context) {
  context.fillStyle = '#2a2d31';
  context.fillRect(652, 830, 16, 90);
  context.beginPath();
  context.roundRect(590, 664, 142, 172, 14);
  context.fill();
  context.fillStyle = '#120606';
  context.fillRect(604, 712, 114, 58);
  write(context, { text: 'मीटर', x: 661, y: 690, size: 30, colour: '#f2b21c' });
  write(context, { text: '₹ 30', x: 661, y: 743, size: 44, colour: '#ff4a32' });
  write(context, { text: 'चालू आहे', x: 661, y: 804, size: 26, colour: '#8fe08a' });
}

// Paper with everything on it but the rickshaw, in a clear plastic cover.
function drawCard(context) {
  const { width, height } = SIZE;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#cfd4d6';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#f4f1e8';
  context.fillRect(20, 40, width - 40, height - 60);
  drawTabs(context);
  for (const line of LINES) write(context, line);
  drawMeter(context);
  context.fillStyle = '#7c1d26';
  context.fillRect(32, 934, width - 64, 58);
  write(context, { text: 'मीटर बंद नाही. विचारू नये.', y: 964, size: 34, colour: '#fff' });
}

// The rickshaw with its driver, once its `pictures` are there.
function drawRickshaw(context, pictures) {
  context.save();
  context.translate(24, 506);
  context.scale(0.53, 0.53);
  LAYERS.forEach(({ at, turn }, i) => {
    if (!at) {
      context.drawImage(pictures[i], 0, 0, ART.width, ART.height);
      return;
    }
    context.save();
    context.translate(at[0] * ART.width, at[1] * ART.height);
    context.transform(...turn, 0, 0);
    context.drawImage(pictures[i], -WHEEL / 2, -WHEEL / 2, WHEEL, WHEEL);
    context.restore();
  });
  context.restore();
}

async function loadPicture(url) {
  const picture = new Image();
  picture.src = url;
  await picture.decode();
  return picture;
}

// The picture of the fare card. The rickshaw on it comes a moment later than the text.
export function createFareCardPicture() {
  const texture = createCanvasTexture(SIZE.width, SIZE.height, drawCard);
  texture.anisotropy = 8;
  Promise.all(LAYERS.map(({ url }) => loadPicture(url)))
    .then((pictures) => {
      drawRickshaw(texture.image.getContext('2d'), pictures);
      texture.needsUpdate = true;
    })
    // The card says the same without the drawing.
    .catch((error) => console.warn('The fare card has no drawing:', error));
  return texture;
}
