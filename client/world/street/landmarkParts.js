import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { createLitSign } from '../nightfall.js';
import { createLeafCards, createLeafMaterial } from './foliage.js';
import { drawText } from './signAtlas.js';

const TILE_PIXELS = 128;
const SIGN_PIXELS_PER_METRE = 170;

// A flat bar between two [x, y] points of the same upright plane.
export function bar([fromX, fromY], [toX, toY], thickness, depth, z) {
  const length = Math.hypot(toX - fromX, toY - fromY);
  return new THREE.BoxGeometry(length, thickness, depth)
    .rotateZ(Math.atan2(toY - fromY, toX - fromX))
    .translate((fromX + toX) / 2, (fromY + toY) / 2, z);
}

// Rows of red clay tiles. The picture repeats every half metre.
function createTileTexture() {
  const size = TILE_PIXELS;
  const texture = createCanvasTexture(size, size, (context) => {
    for (let row = 0; row < 2; row++) {
      const top = (row * size) / 2;
      for (let column = 0; column < 4; column++) {
        const left = (column * size) / 4;
        // Each tile is lit in the middle and dark where the next one overlaps it.
        const shade = context.createLinearGradient(left, 0, left + size / 4, 0);
        shade.addColorStop(0, '#46180f');
        shade.addColorStop(0.4, '#833527');
        shade.addColorStop(1, '#5c2118');
        context.fillStyle = shade;
        context.fillRect(left, top, size / 4, size / 2);
      }
      context.fillStyle = 'rgba(40, 12, 8, 0.65)';
      context.fillRect(0, top + size / 2 - 7, size, 7);
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

// Tiled roof made of flat slopes. Each slope is four [x, y, z] corners, going round from the
// bottom left as seen from outside.
export function createTiledRoof(slopes) {
  const positions = [];
  const uvs = [];
  for (const slope of slopes) {
    const corners = slope.map((corner) => new THREE.Vector3(...corner));
    const across = corners[1].clone().sub(corners[0]).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const offset = corners[i].clone().sub(corners[0]);
      const along = offset.dot(across);
      const up = Math.sqrt(Math.max(0, offset.lengthSq() - along ** 2));
      positions.push(...corners[i].toArray());
      uvs.push(along * 2, up * 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: createTileTexture(), roughness: 0.9 })
  );
}

// A flat wall of any outline with words on it, as plain text and without any real logo. `outline`
// holds [x, y] corners in metres, and each of `words` is { text, x, y, size, colour } on that wall. A
// big sign that is only seen from far away needs fewer `pixelsPerMetre`.
export function createSignFace({
  outline,
  z,
  background,
  words,
  pixelsPerMetre = SIGN_PIXELS_PER_METRE
}) {
  const across = outline.map(([x]) => x);
  const heights = outline.map(([, y]) => y);
  const left = Math.min(...across);
  const top = Math.max(...heights);
  const width = Math.max(...across) - left;
  const height = top - Math.min(...heights);
  const scale = pixelsPerMetre;
  const map = createCanvasTexture(width * scale, height * scale, (context) => {
    context.fillStyle = background;
    context.fillRect(0, 0, width * scale, height * scale);
    for (const { text, x, y, size, colour } of words) {
      const place = { size: size * scale, maxWidth: width * scale };
      const at = [(x - left) * scale, (top - y) * scale];
      // A shadow below makes the letters look raised.
      drawText(context, text, {
        ...place,
        x: at[0] + 3,
        y: at[1] + 4,
        colour: '#a3a49d'
      });
      drawText(context, text, { ...place, x: at[0], y: at[1], colour });
    }
  });
  map.anisotropy = 8;
  const face = new THREE.ShapeGeometry(
    new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  );
  const { position, uv } = face.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) - left) / width, 1 - (top - position.getY(i)) / height);
  }
  return new THREE.Mesh(face.translate(0, 0, z), createLitSign(map, 0.7));
}

// Leaves of everything that grows in pots and planters, as one mesh. Each clump is
// { x, y, z, count, width, depth, height, size }, with `y` where its leaves begin.
export function createPotPlants(clumps, leafTexture, seed) {
  const random = createRandom(seed);
  const cards = clumps.flatMap(({ x, y, z, count, width, depth, height, size }) =>
    Array.from({ length: count }, () => ({
      x: x + (random() - 0.5) * width,
      y: y + random() * height,
      z: z + (random() - 0.5) * depth,
      size: size * (0.8 + random() * 0.4)
    }))
  );
  const { z } = clumps[0];
  return new THREE.Mesh(
    createLeafCards(cards, { x: 0, y: 0.6, z }, random),
    createLeafMaterial(leafTexture, 0xf4fad8)
  );
}
