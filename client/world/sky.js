import * as THREE from 'three';
import { createRandom } from '../../shared/random.js';
import { createCanvasTexture } from '../canvasTexture.js';

const CLOUD_SEED = 7;
const SKYLINE_SEED = 19;
const BUILDING_COLOURS = ['#a59c88', '#8d8779', '#b3a688', '#97928a'];

function drawCloud(context, x, y, size, random) {
  for (let i = 0; i < 9; i++) {
    const puffX = x + (random() - 0.5) * size * 2.6;
    const puffY = y + (random() - 0.5) * size * 0.4;
    const radius = size * (0.35 + random() * 0.45);
    const gradient = context.createRadialGradient(puffX, puffY, 0, puffX, puffY, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,0.32)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(puffX - radius, puffY - radius, radius * 2, radius * 2);
  }
}

// Buildings and trees along both sides of a street that runs north, for reflections. They look
// lower the further along the street they are. Drawn on the same 2048 by 1024 picture as the sky.
export function drawStreetSkyline(context) {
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

// Hazy sky that fades into `horizonColour`, which must match the fog. `drawSkyline` can put
// something in front of it.
export function createSky(
  horizonColour,
  groundColour = horizonColour,
  zenithColour = '#3f7fb8',
  drawSkyline = null
) {
  const random = createRandom(CLOUD_SEED);
  const texture = createCanvasTexture(2048, 1024, (context) => {
    const gradient = context.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, zenithColour);
    gradient.addColorStop(1, horizonColour);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 2048, 512);
    context.fillStyle = groundColour;
    context.fillRect(0, 511, 2048, 513);
    for (let i = 0; i < 22; i++) {
      drawCloud(
        context,
        random() * 2048,
        250 + random() * 170,
        40 + random() * 60,
        random
      );
    }
    drawSkyline?.(context);
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}
