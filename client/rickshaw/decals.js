import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCanvasTexture } from '../canvasTexture.js';

const TEXTURE_SIZE = 256;
// Parts of the picture, in pixels from its top left corner.
const REGIONS = {
  plate: { x: 0, y: 0, width: 256, height: 136 },
  diamond: { x: 0, y: 136, width: 120, height: 120 },
  lens: { x: 128, y: 144, width: 120, height: 64 }
};
const LENSES = [-1, 1].map((side) => ({
  region: 'lens',
  size: [0.085, 0.05],
  place: [side * 0.43, 0.6425, 1.3275]
}));
const DECALS = [
  { region: 'plate', size: [0.25, 0.133], place: [0.415, 0.497, 1.328] },
  { region: 'diamond', size: [0.1, 0.1], place: [-0.43, 0.505, 1.306] },
  ...LENSES
];

// Yellow plate with its number on two lines.
function drawPlate(context, lines) {
  const { width, height } = REGIONS.plate;
  context.fillStyle = '#f5b400';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#1a1a1a';
  context.lineWidth = 4;
  context.strokeRect(5, 5, width - 10, height - 10);
  context.fillStyle = '#111';
  context.font = 'bold 54px Arial, sans-serif';
  lines.forEach((line, i) => context.fillText(line, width / 2, 42 + i * 56, width - 24));
}

// White diamond that says the rickshaw runs on gas.
function drawDiamond(context) {
  const { x, y, width, height } = REGIONS.diamond;
  const [middleX, middleY] = [x + width / 2, y + height / 2];
  context.fillStyle = '#e9ece8';
  context.beginPath();
  context.moveTo(middleX, y + 4);
  context.lineTo(x + width - 4, middleY);
  context.lineTo(middleX, y + height - 4);
  context.lineTo(x + 4, middleY);
  context.fill();
  context.fillStyle = '#1c5a36';
  context.font = 'bold 34px Arial, sans-serif';
  context.fillText('CNG', middleX, middleY);
}

// White part of the tail lamps, with the ribs of a reflector.
function drawLens(context) {
  const { x, y, width, height } = REGIONS.lens;
  context.fillStyle = '#d9dcda';
  context.fillRect(x, y, width, height);
  context.fillStyle = '#b4b9b8';
  for (let across = 0; across < width; across += 12) {
    context.fillRect(x + across, y, 3, height);
  }
}

// Flat piece of the picture, facing backwards.
function createDecal({ region, size, place }) {
  const { x, y, width, height } = REGIONS[region];
  const geometry = new THREE.PlaneGeometry(...size).translate(...place);
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      (x + uv.getX(i) * width) / TEXTURE_SIZE,
      1 - (y + (1 - uv.getY(i)) * height) / TEXTURE_SIZE
    );
  }
  return geometry;
}

// Number plate, gas diamond and white lamp parts on the back, in one draw call.
export function createDecals(numberLines) {
  const map = createCanvasTexture(TEXTURE_SIZE, TEXTURE_SIZE, (context) => {
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.clearRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    drawPlate(context, numberLines);
    drawDiamond(context);
    drawLens(context);
  });
  map.anisotropy = 4;
  return new THREE.Mesh(
    mergeGeometries(DECALS.map(createDecal)),
    new THREE.MeshStandardMaterial({ map, roughness: 0.5, alphaTest: 0.5 })
  );
}
