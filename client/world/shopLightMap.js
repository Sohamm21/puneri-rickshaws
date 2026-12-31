import { SHOP_LIGHT } from '../../shared/config.js';
import { clamp } from '../../shared/math.js';

const { reach: REACH, height: HEIGHT, sampleSpacing: SAMPLE_SPACING } = SHOP_LIGHT;

// Splits an open shopfront into spots of light next to each other, which shine forwards only. A bulb
// without a `width` shines to all sides.
export function getLightSpots({ x, z, yaw = 0, width = 0, power, warmth }) {
  const count = Math.max(1, Math.round(width / SAMPLE_SPACING));
  const forward = width > 0 ? { x: Math.sin(yaw), z: Math.cos(yaw) } : null;
  return Array.from({ length: count }, (_, i) => {
    const along = ((i + 0.5) / count - 0.5) * width;
    return {
      x: x + Math.cos(yaw) * along,
      z: z - Math.sin(yaw) * along,
      forward,
      power: power / count,
      warmth
    };
  });
}

// How bright a spot of light is at a place on the ground that lies `x` and `z` metres from right below
// it: weaker with the square of the distance, and for a shop also to its sides.
export function getSpotBrightness({ forward, power }, x, z) {
  // Asked for millions of places, and most of them get nothing.
  const awaySquared = x * x + z * z;
  if (awaySquared >= REACH * REACH) return 0;
  const facing = forward ? x * forward.x + z * forward.z : HEIGHT;
  if (facing <= 0) return 0;
  const distanceSquared = awaySquared + HEIGHT * HEIGHT;
  // Ends softly at its reach.
  const window = (1 - awaySquared / (REACH * REACH)) ** 2;
  return (power * facing * window) / (distanceSquared * Math.sqrt(distanceSquared));
}

// Draws a map of the light from shops and stalls, seen from above, into `pixels` of `width` by `depth`
// that cover `area` of the world. Red and green say how far away the light comes from, along x and z.
// Blue is the square root of how bright it is, and alpha how white, between a bulb and a tube.
export function drawShopLightMap(pixels, lights, area, { width, depth }) {
  const cell = { x: area.width / width, z: area.depth / depth };
  const sums = new Float32Array(width * depth * 4);
  for (const spot of lights.flatMap(getLightSpots)) {
    const column = (spot.x - area.x) / cell.x;
    const row = (spot.z - area.z) / cell.z;
    const columns = REACH / cell.x;
    const rows = REACH / cell.z;
    const lastRow = Math.min(depth - 1, row + rows);
    const lastColumn = Math.min(width - 1, column + columns);
    for (let j = Math.max(0, Math.floor(row - rows)); j <= lastRow; j++) {
      for (let i = Math.max(0, Math.floor(column - columns)); i <= lastColumn; i++) {
        const x = (i + 0.5 - column) * cell.x;
        const z = (j + 0.5 - row) * cell.z;
        const brightness = getSpotBrightness(spot, x, z);
        if (brightness === 0) continue;
        const at = (j * width + i) * 4;
        sums[at] -= x * brightness;
        sums[at + 1] -= z * brightness;
        sums[at + 2] += brightness;
        sums[at + 3] += (1 - spot.warmth) * brightness;
      }
    }
  }
  for (let at = 0; at < sums.length; at += 4) {
    const brightness = sums[at + 2];
    // Most of the map is out of reach of every shop.
    const share = brightness > 0 ? 1 / brightness : 0;
    pixels[at] = Math.round(((sums[at] * share) / REACH / 2 + 0.5) * 255);
    pixels[at + 1] = Math.round(((sums[at + 1] * share) / REACH / 2 + 0.5) * 255);
    pixels[at + 2] = Math.round(Math.sqrt(clamp(brightness, 0, 1)) * 255);
    pixels[at + 3] = Math.round(sums[at + 3] * share * 255);
  }
}
