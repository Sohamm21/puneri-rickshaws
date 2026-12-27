import * as THREE from 'three';
import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';

const TEXTURE_SIZE = 512;
const TWIG_COUNT = 62;
const LEAVES_PER_TWIG = 24;
const TEXTURE_SEED = 5;

// Leaves in pairs along one thin twig. Later twigs lie on top, so they are lighter.
function drawTwig(context, order, random) {
  const middle = TEXTURE_SIZE / 2;
  const startAngle = random() * Math.PI * 2;
  const start = random() * TEXTURE_SIZE * 0.24;
  const length = TEXTURE_SIZE * (0.1 + random() * 0.14);
  const bend = (random() - 0.5) * 1.6;
  const hue = 66 + random() * 28;
  for (let i = 0; i < LEAVES_PER_TWIG; i++) {
    const along = i / LEAVES_PER_TWIG;
    const angle = startAngle + bend * along;
    const reach = start + length * along;
    const side = i % 2 === 0 ? 1 : -1;
    const x = middle + Math.cos(angle) * reach + Math.cos(angle + side * 1.3) * 9;
    const y = middle + Math.sin(angle) * reach + Math.sin(angle + side * 1.3) * 9;
    const lightness = 15 + order * 20 + random() * 12;
    context.fillStyle = `hsl(${hue}, ${24 + random() * 14}%, ${lightness}%)`;
    context.beginPath();
    context.ellipse(
      x,
      y,
      8 + random() * 6,
      3.5 + random() * 2,
      angle + side * 0.8,
      0,
      Math.PI * 2
    );
    context.fill();
  }
}

// A loose sprig of small dusty leaves with see-through gaps.
export function createLeafTexture() {
  const random = createRandom(TEXTURE_SEED);
  const texture = createCanvasTexture(TEXTURE_SIZE, TEXTURE_SIZE, (context) => {
    for (let twig = 0; twig < TWIG_COUNT; twig++) {
      drawTwig(context, twig / TWIG_COUNT, random);
    }
  });
  texture.anisotropy = 4;
  return texture;
}

export function createLeafMaterial(texture, tint) {
  return new THREE.MeshStandardMaterial({
    map: texture,
    color: tint,
    vertexColors: true,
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
// away from `centre`, which makes the whole clump look round. `thinBy` keeps one card in that many
// and makes them larger, so a distant tree keeps its outline.
export function createLeafCards(cards, centre, random, thinBy = 1) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colours = [];
  const furthest = Math.max(
    ...cards.map(({ x, y, z }) => Math.hypot(x - centre.x, y - centre.y, z - centre.z))
  );
  const corner = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const turn = new THREE.Euler();
  const grow = thinBy ** 0.45;
  cards.forEach(({ x, y, z, size }, i) => {
    turn.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    normal.set(x - centre.x, y - centre.y + size * 0.6, z - centre.z).normalize();
    const outwards = Math.hypot(x - centre.x, y - centre.y, z - centre.z) / furthest;
    // Little light reaches the middle of a clump, and some sprigs are drier than others.
    const light = lerp(0.45, 1.15, outwards) * (0.85 + random() * 0.3);
    const dryness = random() * 0.14;
    // Skipped only now, so the cards that stay are turned the same way at every distance.
    if (i % thinBy !== 0) return;
    for (const index of CARD_TRIANGLES) {
      const [across, up] = CARD_CORNERS[index];
      corner.set(across * size * grow, up * size * grow, 0).applyEuler(turn);
      positions.push(corner.x + x, corner.y + y, corner.z + z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(across + 0.5, up + 0.5);
      colours.push(light * (1 + dryness), light, light * (1 - dryness));
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}
