import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { lightFromDoor } from '../nightfall.js';
import { createLeafCards, createLeafMaterial } from './foliage.js';

const TILE_PIXELS = 128;
// How much of the light of the lamps beside them reaches plants in pots.
const DOOR_LIGHT = 0.32;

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
    lightFromDoor(createLeafMaterial(leafTexture, 0xf4fad8), DOOR_LIGHT)
  );
}
