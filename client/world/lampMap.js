import { clamp } from '../../shared/math.js';

// Metres from right below a lamp to where its light ends.
export const LAMP_REACH = 20;
// A bit more than a metre a pixel for a map with all its roads.
export const LAMP_MAP = { width: 1024, depth: 1536 };

// How bright a lamp at `height` lights the ground at `away` metres from right below it, from 1 to 0.
export function getBrightness(away, height) {
  if (away >= LAMP_REACH) return 0;
  const window = (1 - (away / LAMP_REACH) ** 2) ** 2;
  return window * (height ** 2 / (height ** 2 + away ** 2)) ** 1.5;
}

// The part of the world that the light of all lamps falls in.
function getArea(heads) {
  const xs = heads.map(({ x }) => x);
  const zs = heads.map(({ z }) => z);
  const margin = LAMP_REACH + 2;
  const x = Math.min(...xs) - margin;
  const z = Math.min(...zs) - margin;
  return {
    x,
    z,
    width: Math.max(...xs) + margin - x,
    depth: Math.max(...zs) + margin - z
  };
}

// Draws a map of the lamplight, seen from above, into `pixels`. Red and green say how far away the
// light comes from, along x and z, and blue is the square root of how bright it is, which keeps
// dim light smooth. Returns the `area` of the world that the map covers.
export function drawLampMap(pixels, heads, height) {
  const area = getArea(heads);
  const { width, depth } = LAMP_MAP;
  const sums = new Float32Array(width * depth * 3);
  const cell = { x: area.width / width, z: area.depth / depth };
  for (const head of heads) {
    const column = (head.x - area.x) / cell.x;
    const row = (head.z - area.z) / cell.z;
    const columns = LAMP_REACH / cell.x;
    const rows = LAMP_REACH / cell.z;
    for (let j = Math.floor(row - rows); j <= row + rows; j++) {
      for (let i = Math.floor(column - columns); i <= column + columns; i++) {
        const x = (column - i - 0.5) * cell.x;
        const z = (row - j - 0.5) * cell.z;
        const brightness = getBrightness(Math.hypot(x, z), height);
        const at = (j * width + i) * 3;
        sums[at] += x * brightness;
        sums[at + 1] += z * brightness;
        sums[at + 2] += brightness;
      }
    }
  }
  for (let i = 0; i < width * depth; i++) {
    const brightness = sums[i * 3 + 2];
    // Most of the map is out of reach of every lamp.
    const share = brightness > 0 ? 0.5 / brightness / LAMP_REACH : 0;
    pixels[i * 4] = Math.round((sums[i * 3] * share + 0.5) * 255);
    pixels[i * 4 + 1] = Math.round((sums[i * 3 + 1] * share + 0.5) * 255);
    pixels[i * 4 + 2] = Math.round(Math.sqrt(clamp(brightness, 0, 1)) * 255);
    pixels[i * 4 + 3] = 255;
  }
  return area;
}
