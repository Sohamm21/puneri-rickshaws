import * as THREE from 'three';
import { clamp, easeBetween, lerp } from '../../../../shared/math.js';
import { createRandom } from '../../../../shared/random.js';

// Four puffs beside each other in both directions.
const SIZE = 256;
export const PUFFS_ACROSS = 2;
const LAYERS = 6;
const GRID = 64;

// Soft noise from 0 to 1 with ever finer layers.
function createNoise(seed) {
  const random = createRandom(seed);
  const values = Float32Array.from({ length: GRID * GRID }, random);
  const read = (x, y) => values[(y & (GRID - 1)) * GRID + (x & (GRID - 1))];
  function smooth(x, y) {
    const [left, top] = [Math.floor(x), Math.floor(y)];
    const [across, down] = [easeBetween(0, 1, x - left), easeBetween(0, 1, y - top)];
    return lerp(
      lerp(read(left, top), read(left + 1, top), across),
      lerp(read(left, top + 1), read(left + 1, top + 1), across),
      down
    );
  }
  return (x, y) => {
    let sum = 0;
    let share = 0.5;
    for (let layer = 0; layer < LAYERS; layer++) {
      sum += share * smooth(x * 2 ** layer + layer * 17, y * 2 ** layer + layer * 31);
      share /= 2;
    }
    return sum / (1 - 2 * share);
  };
}

// How thick one puff is at each of its pixels: billows that get thinner towards a ragged edge.
function paintPuff(seed) {
  const noise = createNoise(seed);
  const thickness = new Float32Array(SIZE * SIZE);
  for (let row = 0; row < SIZE; row++) {
    for (let column = 0; column < SIZE; column++) {
      const [x, y] = [(column / SIZE) * 2 - 1, (row / SIZE) * 2 - 1];
      // The noise is bent by itself, which makes it curl.
      const bend = noise(x * 1.7 + 9, y * 1.7 + 4) - 0.5;
      const curls = noise(x * 2.2 + bend * 2.4 + 20, y * 2.2 - bend * 2.4 + 20);
      const away = Math.hypot(x, y) + (curls - 0.5) * 0.75;
      const body = 1 - easeBetween(0.12, 0.82, away);
      const inside = 1 - easeBetween(0.8, 0.98, Math.hypot(x, y));
      thickness[row * SIZE + column] = body * lerp(0.55, 1, curls) * inside;
    }
  }
  return thickness;
}

// The picture of all puffs: which way the surface of the smoke faces in red and green, and how thick it is in alpha.
export function createPuffPicture() {
  const side = SIZE * PUFFS_ACROSS;
  const pixels = new Uint8Array(side * side * 4);
  for (let puff = 0; puff < PUFFS_ACROSS ** 2; puff++) {
    const thickness = paintPuff(101 + puff * 13);
    const read = (column, row) =>
      thickness[clamp(row, 0, SIZE - 1) * SIZE + clamp(column, 0, SIZE - 1)];
    const [startX, startY] = [puff % PUFFS_ACROSS, Math.floor(puff / PUFFS_ACROSS)];
    for (let row = 0; row < SIZE; row++) {
      for (let column = 0; column < SIZE; column++) {
        const at = ((startY * SIZE + row) * side + startX * SIZE + column) * 4;
        const slope = [
          read(column - 4, row) - read(column + 4, row),
          read(column, row - 4) - read(column, row + 4)
        ];
        pixels[at] = clamp(128 + slope[0] * 420, 0, 255);
        pixels[at + 1] = clamp(128 + slope[1] * 420, 0, 255);
        pixels[at + 3] = Math.round(thickness[row * SIZE + column] * 255);
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, side, side);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
