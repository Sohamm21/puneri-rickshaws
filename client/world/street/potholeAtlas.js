import * as THREE from 'three';
import { getPotholeDepth } from '../../../shared/street/potholes.js';
import { getEdgeDistance, getFloorDepth } from '../../../shared/street/potholeShape.js';
import { clamp, easeBetween, lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createNoiseLayer } from '../../noise.js';

// Metres and pixels that the square picture of one hole and the road around it covers.
export const TILE = { metres: 4, pixels: 96 };
// Metres to each side of the broken edge that are told apart, and the depth that is stored as 1.
export const STORED = { edge: 0.4, depth: 0.16 };
const HALF_TILE = TILE.metres / 2;
// No cracks and gravel are further than this from the edge, in metres.
const FURTHEST = 1.25;
const NOISE_CELLS = 7;
const TRACK_WIDTH = 0.16;
// Loose stones lie further along the road than beside a hole, as wheels throw them forward.
const THROWN = { forward: 0.45, back: 0.7 };

// How broken the tar is and how much gravel lies there, both from 0 to 1.
function getSurroundings(
  { form, halfWidth, spread, trackAt },
  noiseAt,
  right,
  back,
  edge
) {
  const noise = noiseAt(right / TILE.metres + 0.5, back / TILE.metres + 0.5);
  const track = Math.exp(-(((right - trackAt * halfWidth) / TRACK_WIDTH) ** 2));
  const fade = easeBetween(HALF_TILE - 0.05, HALF_TILE - 0.4, Math.hypot(right, back));
  if (edge > 0) {
    return { cracks: 1, gravel: lerp(0.35, 1, noise) * (1 - 0.8 * track) };
  }
  const stretch = back < 0 ? THROWN.forward : THROWN.back;
  const thrown = getEdgeDistance(form, right, back * stretch);
  return {
    cracks: fade * easeBetween(-spread * lerp(0.4, 1.6, noise), 0, edge),
    gravel: fade * 0.7 * easeBetween(-0.55, 0.05, thrown) * lerp(0.35, 1, noise)
  };
}

// Fills the picture of one hole. Its four numbers per pixel are the depth of the floor, the
// distance to the broken edge, cracks and gravel. `neighbours` are holes that it must not cover.
function drawTile(data, width, corner, pothole, neighbours) {
  const random = createRandom(Math.floor(pothole.shape * 1e6) + 1);
  const noiseAt = createNoiseLayer(NOISE_CELLS, random);
  const look = {
    ...pothole,
    spread: lerp(0.3, 0.75, random()),
    trackAt: lerp(-0.5, 0.5, random())
  };
  const cos = Math.cos(pothole.yaw);
  const sin = Math.sin(pothole.yaw);
  for (let row = 0; row < TILE.pixels; row++) {
    const back = ((row + 0.5) / TILE.pixels) * TILE.metres - HALF_TILE;
    for (let column = 0; column < TILE.pixels; column++) {
      const right = ((column + 0.5) / TILE.pixels) * TILE.metres - HALF_TILE;
      const edge = getEdgeDistance(pothole.form, right, back);
      const i = ((corner.row + row) * width + corner.column + column) * 4;
      // Nothing of a hole reaches this far, and the picture starts out empty.
      if (edge < -FURTHEST) continue;
      const x = pothole.x + right * cos + back * sin;
      const z = pothole.z - right * sin + back * cos;
      const isCovered =
        neighbours.length > 0 && edge < 0 && getPotholeDepth(neighbours, x, z) > 0;
      const { cracks, gravel } = isCovered
        ? { cracks: 0, gravel: 0 }
        : getSurroundings(look, noiseAt, right, back, edge);
      data[i] = (255 * getFloorDepth(pothole, right, back, edge)) / STORED.depth;
      data[i + 1] = 255 * clamp(edge / STORED.edge / 2 + 0.5, 0, 1);
      data[i + 2] = 255 * cracks;
      data[i + 3] = 255 * gravel;
    }
  }
}

// How many holes lie beside and above each other in the picture.
function getGrid({ length }) {
  const columns = Math.ceil(Math.sqrt(length));
  return { columns, rows: Math.ceil(length / columns) };
}

// Paints every hole into one picture of { data, width, height }.
export function paintHoles(potholes) {
  const { columns, rows } = getGrid(potholes);
  const width = columns * TILE.pixels;
  const height = rows * TILE.pixels;
  const data = new Uint8Array(width * height * 4);
  potholes.forEach((pothole, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const neighbours = potholes.filter(
      (other) =>
        other !== pothole &&
        Math.hypot(other.x - pothole.x, other.z - pothole.z) < TILE.metres * 1.5
    );
    const corner = { row: row * TILE.pixels, column: column * TILE.pixels };
    drawTile(data, width, corner, pothole, neighbours);
  });
  return { data, width, height };
}

// The texture of that picture, which is painted now if there is no ready one from groundPictures.js. Returns the
// `texture`, the size of a metre in it as `perMetre`, and `middles`, the place of the middle of each hole in it.
export function createPotholeAtlas(
  potholes,
  { data, width, height } = paintHoles(potholes)
) {
  const { columns, rows } = getGrid(potholes);
  const middles = potholes.map((_, i) => [
    ((i % columns) + 0.5) / columns,
    (Math.floor(i / columns) + 0.5) / rows
  ]);
  const texture = new THREE.DataTexture(data, width, height);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const perMetre = [1 / (columns * TILE.metres), 1 / (rows * TILE.metres)];
  return { texture, perMetre, middles };
}
