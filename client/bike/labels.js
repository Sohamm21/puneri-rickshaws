import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCanvasTexture } from '../canvasTexture.js';
import { COWL, TANK } from './bodywork.js';
import { createPatch, SIDES } from './shapes.js';

const SIZE = 256;
const INK = '#15161a';
const YELLOW = '#f5b400';
// Parts of the picture, in pixels from its top left corner.
const TAXI = { x: 0, y: 0, width: 256, height: 112 };
const PLATE = { x: 0, y: 120, width: 256, height: 136 };

// Yellow flash with the words that are on every bike taxi.
function drawTaxi(context) {
  const { width, height } = TAXI;
  context.fillStyle = YELLOW;
  context.beginPath();
  context.roundRect(3, 3, width - 6, height - 6, 44);
  context.fill();
  context.fillStyle = INK;
  context.font = 'italic bold 52px Arial, sans-serif';
  context.fillText('BIKE TAXI', width / 2, height / 2 + 3, width - 34);
}

// Yellow plate with its number on two lines, like that of the rickshaws.
function drawPlate(context, lines) {
  const { y, width, height } = PLATE;
  context.fillStyle = YELLOW;
  context.fillRect(0, y, width, height);
  context.strokeStyle = INK;
  context.lineWidth = 4;
  context.strokeRect(5, y + 5, width - 10, height - 10);
  context.fillStyle = INK;
  context.font = 'bold 54px Arial, sans-serif';
  lines.forEach((line, i) =>
    context.fillText(line, width / 2, y + 42 + i * 56, width - 24)
  );
}

// Gives a grid of `steps` its part of the picture. `getPlace` turns the shares across and along the
// grid into shares from the left and from the bottom of that part.
function mapPicture(geometry, { x, y, width, height }, steps, getPlace) {
  const uv = [];
  for (let row = 0; row <= steps[1]; row++) {
    for (let column = 0; column <= steps[0]; column++) {
      const [right, up] = getPlace(column / steps[0], row / steps[1]);
      uv.push((x + right * width) / SIZE, 1 - (y + (1 - up) * height) / SIZE);
    }
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

// The words along one side of the tank, on its curved flank.
function createTankLabel(side) {
  const steps = [6, 10];
  const patch = createPatch(TANK, {
    across: [side * 0.88, side * 0.5],
    along: [0.2, 0.62],
    steps,
    lift: 0.0215
  });
  return mapPicture(patch, TAXI, steps, (up, back) => [side > 0 ? 1 - back : back, up]);
}

// The words on the front, above the headlamp.
function createCowlLabel() {
  const steps = [8, 3];
  const patch = createPatch(COWL, {
    across: [-0.42, 0.42],
    along: [0.54, 0.69],
    steps,
    lift: 0.004
  });
  return mapPicture(patch, TAXI, steps, (across, up) => [1 - across, up]);
}

const createMesh = (geometry, material) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
};

// Words and number plates in one picture. The front ones are apart because they turn with the
// handlebar.
export function createLabels(numberLines) {
  const map = createCanvasTexture(SIZE, SIZE, (context) => {
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.clearRect(0, 0, SIZE, SIZE);
    drawTaxi(context);
    drawPlate(context, numberLines);
  });
  map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.35,
    alphaTest: 0.5,
    side: THREE.DoubleSide
  });
  const plate = (width, height) =>
    mapPicture(new THREE.PlaneGeometry(width, height), PLATE, [1, 1], (right, down) => [
      right,
      1 - down
    ]);
  const rear = plate(0.21, 0.125).translate(0, 0.665, 1.0275);
  const front = plate(0.19, 0.095)
    .rotateX(0.2)
    .rotateY(Math.PI)
    .translate(0, 0.765, -0.625);
  return {
    body: createMesh(mergeGeometries([...SIDES.map(createTankLabel), rear]), material),
    steering: createMesh(mergeGeometries([createCowlLabel(), front]), material)
  };
}
