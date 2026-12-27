import * as THREE from 'three';
import { createRandom } from '../../shared/random.js';
import { createCanvasTexture } from '../canvasTexture.js';
import { createSkyGrid } from './atmosphere.js';

const CLOUD_SEED = 7;
const SKYLINE_SEED = 19;
const GRAIN_SEED = 5;
// Radius of the sun in pixels, a little larger than life because it dazzles.
const SUN_SIZE = 5;
const BUILDING_COLOURS = ['#a59c88', '#8d8779', '#b3a688', '#97928a'];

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

// Buildings and trees along both sides of a street that runs north, for reflections. They look
// lower the further along the street they are. Drawn on the same 2048 by 1024 picture as the sky.
function drawStreetSkyline(context) {
  const random = createRandom(SKYLINE_SEED);
  for (let x = 0; x < 2048;) {
    const width = 40 + random() * 70;
    // The road leaves the picture at a quarter and at three quarters of its width.
    const sideways = Math.abs(Math.cos(((x + width / 2) / 2048) * Math.PI * 2));
    const height = (90 + random() * 90) * sideways;
    const isTree = random() < 0.4;
    context.fillStyle = isTree ? '#4c5a35' : BUILDING_COLOURS[Math.floor(random() * 4)];
    context.fillRect(x, 512 - height, width + 1, height);
    if (!isTree) {
      context.fillStyle = 'rgba(30, 32, 36, 0.55)';
      for (let y = 512 - height + 12; y < 500; y += 30) {
        context.fillRect(x + 8, y, width - 16, 13);
      }
    }
    x += width;
  }
}

// Clouds in a `colour` of [red, green, blue], from 0 to 255.
function drawClouds(context, colour = [255, 255, 255]) {
  const random = createRandom(CLOUD_SEED);
  for (let i = 0; i < 22; i++) {
    const [x, y, size] = [random() * 2048, 250 + random() * 170, 40 + random() * 60];
    drawCloud(context, { x, y, size, colour }, random);
  }
}

// The sky of atmosphere.js, with the same colour below the horizon as on it.
function drawScatteredSky(context, sky) {
  const getColour = createSkyGrid(sky);
  const random = createRandom(GRAIN_SEED);
  const image = context.createImageData(2048, 1024);
  for (let y = 0; y < 1024; y++) {
    const down = Math.min(1, (y + 0.5) / 512);
    for (let x = 0; x < 2048; x++) {
      const i = (y * 2048 + x) * 4;
      if (y > 512) {
        image.data.copyWithin(i, i - 2048 * 4, i - 2048 * 4 + 4);
        continue;
      }
      // Steps between such similar colours would show as bands without a little grain.
      const grain = random() - 0.5;
      const [red, green, blue] = getColour({ across: (x + 0.5) / 2048, down });
      image.data[i] = red * 255 + grain;
      image.data[i + 1] = green * 255 + grain;
      image.data[i + 2] = blue * 255 + grain;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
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

function createSkyTexture(draw) {
  const texture = createCanvasTexture(2048, 1024, draw);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

// The sky to look at, coloured by the light that air and dust scatter from the sun. Its horizon is
// what distant things fade into in aerialPerspective.js.
export function createScatteredSky(sky, cloudColour) {
  return createSkyTexture((context) => {
    drawScatteredSky(context, sky);
    drawSun(context, sky.sun);
    drawClouds(context, cloudColour);
  });
}

// A plain hazy sky for reflections and light from above, with the street in front. The `tint`
// colours all of it.
export function createSky({ horizon, ground, zenith, tint }) {
  return createSkyTexture((context) => {
    const gradient = context.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, zenith);
    gradient.addColorStop(1, horizon);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 2048, 512);
    context.fillStyle = ground;
    context.fillRect(0, 511, 2048, 513);
    drawClouds(context);
    drawStreetSkyline(context);
    context.globalCompositeOperation = 'multiply';
    context.fillStyle = tint;
    context.fillRect(0, 0, 2048, 1024);
    context.globalCompositeOperation = 'source-over';
  });
}
