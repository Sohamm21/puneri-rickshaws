import * as THREE from 'three';
import { createRandom } from '../../shared/random.js';
import { createCanvasTexture } from '../canvasTexture.js';
import { createBreaks } from '../steps.js';
import { createSkyGrid } from './atmosphere.js';

const CLOUD_SEED = 7;
const GRAIN_SEED = 5;
// Radius of the sun in pixels, a little larger than life because it dazzles.
const SUN_SIZE = 5;

function drawCloud(context, { x, y, size, colour }, random) {
  for (let i = 0; i < 9; i++) {
    const puffX = x + (random() - 0.5) * size * 2.6;
    const puffY = y + (random() - 0.5) * size * 0.4;
    const radius = size * (0.35 + random() * 0.45);
    const gradient = context.createRadialGradient(puffX, puffY, 0, puffX, puffY, radius);
    gradient.addColorStop(0, `rgba(${colour},0.32)`);
    gradient.addColorStop(1, `rgba(${colour},0)`);
    context.fillStyle = gradient;
    context.fillRect(puffX - radius, puffY - radius, radius * 2, radius * 2);
  }
}

// Clouds in a `colour` of [red, green, blue], from 0 to 255.
function drawClouds(context, colour) {
  const random = createRandom(CLOUD_SEED);
  for (let i = 0; i < 22; i++) {
    const [x, y, size] = [random() * 2048, 250 + random() * 170, 40 + random() * 60];
    drawCloud(context, { x, y, size, colour }, random);
  }
}

// The sky of atmosphere.js as a picture, with the same colour below the horizon as on it. That takes a
// while, so it is worked out in small steps.
async function paintScatteredSky(sky) {
  const takeBreak = createBreaks();
  const getColour = createSkyGrid(sky);
  const random = createRandom(GRAIN_SEED);
  const image = new ImageData(2048, 1024);
  const rowLength = 2048 * 4;
  const colour = [0, 0, 0];
  for (let y = 0; y <= 512; y++) {
    await takeBreak();
    const down = Math.min(1, (y + 0.5) / 512);
    for (let x = 0; x < 2048; x++) {
      const i = (y * 2048 + x) * 4;
      // Steps between such similar colours would show as bands without a little grain.
      const grain = random() - 0.5;
      getColour({ across: (x + 0.5) / 2048, down }, colour);
      image.data[i] = colour[0] * 255 + grain;
      image.data[i + 1] = colour[1] * 255 + grain;
      image.data[i + 2] = colour[2] * 255 + grain;
      image.data[i + 3] = 255;
    }
  }
  const lastRow = 512 * rowLength;
  for (let y = 513; y < 1024; y++) {
    image.data.copyWithin(y * rowLength, lastRow, lastRow + rowLength);
  }
  return image;
}

function drawSun(context, { x, y, z }) {
  // It has set.
  if (y < 0) return;
  const across = (Math.atan2(z, x) / (2 * Math.PI) + 0.5) * 2048;
  const down = (0.5 - Math.asin(y) / Math.PI) * 1024;
  const glow = context.createRadialGradient(0, 0, SUN_SIZE, 0, 0, SUN_SIZE * 7);
  glow.addColorStop(0, 'rgba(255,252,240,1)');
  glow.addColorStop(0.18, 'rgba(255,248,228,0.45)');
  glow.addColorStop(1, 'rgba(255,245,220,0)');
  context.save();
  context.translate(across, down);
  // The picture is stretched sideways above the horizon.
  context.scale(1 / Math.sqrt(1 - y * y), 1);
  context.fillStyle = glow;
  context.fillRect(-SUN_SIZE * 7, -SUN_SIZE * 7, SUN_SIZE * 14, SUN_SIZE * 14);
  context.restore();
}

// The sky to look at, coloured by the light that air and dust scatter from the sun. Its horizon is
// what distant things fade into in aerialPerspective.js.
export async function createScatteredSky(sky, cloudColour) {
  const image = await paintScatteredSky(sky);
  const texture = createCanvasTexture(2048, 1024, (context) => {
    context.putImageData(image, 0, 0);
    drawSun(context, sky.sun);
    drawClouds(context, cloudColour);
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}
