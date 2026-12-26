import * as THREE from 'three';
import { createRandom } from '../../shared/random.js';
import { createCanvasTexture } from '../canvasTexture.js';

const CLOUD_SEED = 7;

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

// Hazy sky that fades into `horizonColour`, which must match the fog.
export function createSky(
  horizonColour,
  groundColour = horizonColour,
  zenithColour = '#3f7fb8'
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
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}
