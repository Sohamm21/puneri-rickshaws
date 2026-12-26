import * as THREE from 'three';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';

const TEXTURE_SIZE = 256;
const LEAF_COUNT = 620;
const TEXTURE_SEED = 5;

// A loose sprig of small dusty leaves with see-through gaps.
export function createLeafTexture() {
  const random = createRandom(TEXTURE_SEED);
  const texture = createCanvasTexture(TEXTURE_SIZE, TEXTURE_SIZE, (context) => {
    for (let i = 0; i < LEAF_COUNT; i++) {
      const angle = random() * Math.PI * 2;
      const reach = Math.sqrt(random()) * TEXTURE_SIZE * 0.44;
      // Later leaves lie on top, so they are lighter.
      const lightness = 17 + (i / LEAF_COUNT) * 20 + random() * 9;
      context.fillStyle = `hsl(${72 + random() * 28}, ${30 + random() * 16}%, ${lightness}%)`;
      context.beginPath();
      context.ellipse(
        TEXTURE_SIZE / 2 + Math.cos(angle) * reach,
        TEXTURE_SIZE / 2 + Math.sin(angle) * reach,
        6 + random() * 5,
        3 + random() * 2.5,
        random() * Math.PI,
        0,
        Math.PI * 2
      );
      context.fill();
    }
  });
  texture.anisotropy = 4;
  return texture;
}

export function createLeafMaterial(texture, tint) {
  return new THREE.MeshStandardMaterial({
    map: texture,
    color: tint,
    alphaTest: 0.4,
    roughness: 1
  });
}

const CARD_CORNERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5]
];
// Both windings, so a card is lit the same from either side.
const CARD_TRIANGLES = [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2];

// Flat leaf cards at { x, y, z, size }, turned at random. Their light comes from the direction
// away from `centre`, which makes the whole clump look round.
export function createLeafCards(cards, centre, random) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const corner = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const turn = new THREE.Euler();
  for (const { x, y, z, size } of cards) {
    turn.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    normal.set(x - centre.x, y - centre.y + size * 0.6, z - centre.z).normalize();
    for (const index of CARD_TRIANGLES) {
      const [across, up] = CARD_CORNERS[index];
      corner.set(across * size, up * size, 0).applyEuler(turn);
      positions.push(corner.x + x, corner.y + y, corner.z + z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(across + 0.5, up + 0.5);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}
