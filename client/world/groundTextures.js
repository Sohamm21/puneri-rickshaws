import * as THREE from 'three';
import { createRandom } from '../../shared/random.js';
import { createCanvasTexture } from '../canvasTexture.js';

const SIZE = 512;

function createTile(draw) {
  const texture = createCanvasTexture(SIZE, SIZE, draw);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function addSpeckles(context, width, height, count, seed, strength) {
  const random = createRandom(seed);
  for (let i = 0; i < count; i++) {
    const shade = random() < 0.5 ? 0 : 255;
    context.fillStyle = `rgba(${shade},${shade},${shade},${random() * strength})`;
    const size = 1 + random() * 2;
    context.fillRect(random() * width, random() * height, size, size);
  }
}

export function createAsphaltTexture() {
  return createTile((context) => {
    context.fillStyle = '#cfcfcf';
    context.fillRect(0, 0, SIZE, SIZE);
    addSpeckles(context, SIZE, SIZE, 16000, 21, 0.15);
  });
}

export function createPavingTexture() {
  const random = createRandom(22);
  const tile = SIZE / 8;
  return createTile((context) => {
    context.fillStyle = '#a9a39a';
    context.fillRect(0, 0, SIZE, SIZE);
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 8; column++) {
        const shade = 196 + Math.floor(random() * 26);
        context.fillStyle = `rgb(${shade},${shade - 5},${shade - 12})`;
        context.fillRect(column * tile + 2, row * tile + 2, tile - 4, tile - 4);
      }
    }
    addSpeckles(context, SIZE, SIZE, 6000, 23, 0.16);
  });
}

export function createDirtTexture() {
  return createTile((context) => {
    context.fillStyle = '#d2ccc2';
    context.fillRect(0, 0, SIZE, SIZE);
    addSpeckles(context, SIZE, SIZE, 12000, 24, 0.22);
  });
}

// Maps a tile straight down onto flat ground, `tileSize` metres across.
export function applyGroundUvs(geometry, tileSize) {
  const { position } = geometry.attributes;
  const uvs = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uvs[i * 2] = position.getX(i) / tileSize;
    uvs[i * 2 + 1] = position.getZ(i) / tileSize;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}
