import * as THREE from 'three';
import { createRepaintable } from '../canvasTexture.js';
import { drawPlate, isElectricLook } from '../platePicture.js';
import { getRiderPaint } from './bikePaints.js';
import { createPatch, SIDES } from './shapes.js';

const SIZE = 256;
// Parts of the picture, in pixels from its top left corner.
const TAXI = { x: 0, y: 0, width: 256, height: 112 };
const PLATE = { x: 0, y: 120, width: 256, height: 136 };

// Flash with the words that are on every bike taxi, in the colours of its look.
function drawTaxi(context, { flash, ink }) {
  const { width, height } = TAXI;
  context.fillStyle = flash;
  context.beginPath();
  context.roundRect(3, 3, width - 6, height - 6, 44);
  context.fill();
  context.fillStyle = ink;
  context.font = 'italic bold 52px Arial, sans-serif';
  context.fillText('BIKE TAXI', width / 2, height / 2 + 3, width - 34);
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

// The words on both flanks of a tank, which is a surface of shapes.js. `across` goes from their lower to their upper
// edge.
export function createTankFlashes(
  tank,
  { across: [low, high] = [0.88, 0.5], along = [0.2, 0.62], lift = 0.004 } = {}
) {
  const steps = [6, 10];
  return SIDES.map((side) => {
    const patch = createPatch(tank, {
      across: [side * low, side * high],
      along,
      steps,
      lift
    });
    return mapPicture(patch, TAXI, steps, (up, back) => [side > 0 ? 1 - back : back, up]);
  });
}

// The words on the front of a cowl.
export function createCowlFlash(cowl, along = [0.54, 0.69]) {
  const steps = [8, 3];
  const patch = createPatch(cowl, { across: [-0.42, 0.42], along, steps, lift: 0.004 });
  return mapPicture(patch, TAXI, steps, (across, up) => [1 - across, up]);
}

// A number plate that looks backward.
const createPlate = (width, height) =>
  mapPicture(new THREE.PlaneGeometry(width, height), PLATE, [1, 1], (right, down) => [
    right,
    1 - down
  ]);

export const createRearPlate = () => createPlate(0.21, 0.125).translate(0, 0.665, 1.0275);

// The one in front, whose top leans forward by `tilt` radians.
export const createFrontPlate = ({ y = 0.765, z = -0.625, tilt = 0.2 } = {}) =>
  createPlate(0.19, 0.095).rotateX(tilt).rotateY(Math.PI).translate(0, y, z);

const createMesh = (geometry, material) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
};

// Words and number plates in one picture. The front ones are apart because they turn with the
// handlebar. `shapes` has the { body, steering } of both from bodies/index.js, and `setShapes` changes them. `setPlate`
// paints another number of shared/numberPlates.js on them, and `setLook` gives them the colours
// of a bike look.
export function createLabels(numberPlate, shapes) {
  let shown = {
    plate: numberPlate,
    paint: getRiderPaint('classic'),
    isElectric: false
  };
  const draw = (context, { plate, paint, isElectric }) => {
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.clearRect(0, 0, SIZE, SIZE);
    drawTaxi(context, paint);
    drawPlate(context, PLATE, plate, { isElectric });
  };
  const { texture: map, repaint } = createRepaintable(SIZE, SIZE, draw, shown);
  map.anisotropy = 4;
  function change(changed) {
    if (Object.entries(changed).every(([name, value]) => shown[name] === value)) return;
    shown = { ...shown, ...changed };
    repaint(shown);
  }
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.35,
    alphaTest: 0.5,
    side: THREE.DoubleSide
  });
  const body = createMesh(shapes.body, material);
  const steering = createMesh(shapes.steering, material);
  return {
    body,
    steering,
    setShapes(next) {
      body.geometry = next.body;
      steering.visible = next.steering !== null;
      if (next.steering) steering.geometry = next.steering;
    },
    setPlate: (plate) => change({ plate }),
    setLook: (id) => change({ paint: getRiderPaint(id), isElectric: isElectricLook(id) })
  };
}
