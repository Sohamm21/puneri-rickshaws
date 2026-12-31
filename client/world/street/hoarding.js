import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { loft } from '../../geometry.js';

const SHEET_HEIGHT = 1.9;
const TILE_LENGTH = 12;
const TEXTURE = { width: 1024, height: 192 };
const SEED = 33;

// Green tin sheets with ribs, rust and torn posters.
function drawSheets(context) {
  const { width, height } = TEXTURE;
  const random = createRandom(SEED);
  context.fillStyle = '#4c7a58';
  context.fillRect(0, 0, width, height);
  for (let x = 0; x < width; x += 16) {
    context.fillStyle = 'rgba(12,30,18,0.28)';
    context.fillRect(x, 0, 5, height);
    context.fillStyle = 'rgba(210,235,210,0.1)';
    context.fillRect(x + 7, 0, 4, height);
  }
  for (let i = 0; i < 40; i++) {
    context.fillStyle = `rgba(92,66,40,${0.05 + random() * 0.16})`;
    const drop = 20 + random() * 90;
    context.fillRect(random() * width, height - drop, 8 + random() * 40, drop);
  }
  for (let i = 0; i < 17; i++) {
    const shade = 165 + Math.floor(random() * 60);
    context.fillStyle = `rgba(${shade},${shade},${shade - 12},0.75)`;
    const posterWidth = 14 + random() * 22;
    context.fillRect(
      random() * width,
      50 + random() * 70,
      posterWidth,
      posterWidth * 1.35
    );
  }
}

let material = null;

// The material of all tin sheets on the street.
export function createHoardingMaterial() {
  if (material) return material;
  const map = createCanvasTexture(TEXTURE.width, TEXTURE.height, drawSheets);
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.75,
    side: THREE.DoubleSide
  });
  return material;
}

// Sheets standing on `bottom`, along a list of [x, z] points.
export function createHoardingStrip(points, bottom) {
  const strip = loft(
    points.map(([x, z]) => [
      [x, bottom, z],
      [x, bottom + SHEET_HEIGHT, z]
    ])
  );
  let length = 0;
  const uvs = points.flatMap(([x, z], i) => {
    if (i > 0) length += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    return [length / TILE_LENGTH, 0, length / TILE_LENGTH, 1];
  });
  strip.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return strip;
}
