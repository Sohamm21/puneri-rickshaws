import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createNoiseLayer } from '../../noise.js';

const SEED = 9041;
const PIXELS = 512;
// Metres that the picture covers before it repeats.
export const GRIT_SIZE = 1.5;
// Pieces of cracked tar from side to side of the picture.
const CRACKED_PIECES = 15;
const STONES = 3400;
// Radius of the stones in metres. Most of them are close to the smallest.
const STONE_RADIUS = [0.004, 0.032];
const STONE_SIDES = 6;
const NOISE_CELLS = [6, 13, 31];

const wrap = (value, size) => ((value % size) + size) % size;

// Tar that has cracked like the skin of a crocodile: 0 on a crack and up to 1 inside a piece.
function drawCracks(data, random) {
  const points = Array.from({ length: CRACKED_PIECES ** 2 }, () => [random(), random()]);
  for (let row = 0; row < PIXELS; row++) {
    for (let column = 0; column < PIXELS; column++) {
      const x = (column / PIXELS) * CRACKED_PIECES;
      const y = (row / PIXELS) * CRACKED_PIECES;
      let nearest = Infinity;
      let second = Infinity;
      for (let cellY = Math.floor(y) - 1; cellY <= y + 1; cellY++) {
        for (let cellX = Math.floor(x) - 1; cellX <= x + 1; cellX++) {
          const cell =
            wrap(cellY, CRACKED_PIECES) * CRACKED_PIECES + wrap(cellX, CRACKED_PIECES);
          const awayX = cellX + points[cell][0] - x;
          const awayY = cellY + points[cell][1] - y;
          const away = Math.sqrt(awayX * awayX + awayY * awayY);
          if (away < nearest) {
            second = nearest;
            nearest = away;
          } else second = Math.min(second, away);
        }
      }
      data[(row * PIXELS + column) * 4] = 255 * Math.min(1, second - nearest);
    }
  }
}

// Scatters broken stones with flat sides: how high they are, and a number that is the same all
// over one stone, for its colour and for leaving some out.
function drawStones(data, random) {
  const [least, most] = STONE_RADIUS;
  for (let i = 0; i < STONES; i++) {
    const radius = (lerp(least, most, random() ** 5) / GRIT_SIZE) * PIXELS;
    const middleX = random() * PIXELS;
    const middleY = random() * PIXELS;
    const turn = random() * Math.PI * 2;
    const sides = Array.from({ length: STONE_SIDES }, (_, side) => {
      const angle = turn + ((side + random() * 0.6) / STONE_SIDES) * Math.PI * 2;
      const reach = radius * lerp(0.65, 1, random());
      return [Math.cos(angle) / reach, Math.sin(angle) / reach];
    });
    const kind = 255 * random();
    const reach = Math.ceil(radius * 1.3);
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        let outward = 0;
        for (const [sideX, sideY] of sides) {
          outward = Math.max(outward, x * sideX + y * sideY);
        }
        if (outward >= 1) continue;
        const height =
          Math.min(1, (1 - outward) * 2.2) * Math.min(1, radius / PIXELS / 0.012);
        const column = wrap(Math.round(middleX + x), PIXELS);
        const j = (wrap(Math.round(middleY + y), PIXELS) * PIXELS + column) * 4;
        if (height * 255 < data[j + 1]) continue;
        data[j + 1] = height * 255;
        data[j + 2] = kind;
      }
    }
  }
}

function drawNoise(data, random) {
  const layers = NOISE_CELLS.map((cells) => createNoiseLayer(cells, random));
  for (let i = 0; i < PIXELS * PIXELS; i++) {
    const x = (i % PIXELS) / PIXELS;
    const y = Math.floor(i / PIXELS) / PIXELS;
    const sum = layers.reduce((total, layer) => total + layer(x, y), 0);
    data[i * 4 + 3] = (255 * sum) / layers.length;
  }
}

// Paints what lies in and around potholes, seen from close by, as a picture that repeats. Its four
// numbers are cracks in the tar, the height of stones, which stone it is, and noise.
export function paintGrit() {
  const random = createRandom(SEED);
  const data = new Uint8Array(PIXELS * PIXELS * 4);
  drawCracks(data, random);
  drawStones(data, random);
  drawNoise(data, random);
  return { data, width: PIXELS, height: PIXELS };
}

// The texture of that picture. It is painted now if there is no ready one from groundPictures.js.
export function createGritTexture({ data, width, height } = paintGrit()) {
  const texture = new THREE.DataTexture(data, width, height);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
