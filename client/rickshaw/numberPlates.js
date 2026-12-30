import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRepaintable } from '../canvasTexture.js';
import { drawPlate, isElectricLook } from '../platePicture.js';
import { createFrontPlate, FRONT_PLATE } from './front.js';

const PICTURE = { width: 256, height: 256 };
// Parts of the picture, in pixels from its top left corner.
const REAR = { x: 0, y: 0, width: 256, height: 136 };
const FRONT = { x: 0, y: 144, width: 256, height: 100 };
const REAR_SIZE = [0.25, 0.133];
const REAR_PLACE = [0.415, 0.497, 1.328];

let sharedShape = null;

// Gives a shape its part of the picture. `getPlace` turns the number of a corner into shares from the left
// and from the bottom of that part.
function mapPicture(geometry, { x, y, width, height }, getPlace) {
  const { count } = geometry.attributes.position;
  const uv = [];
  for (let i = 0; i < count; i++) {
    const [right, up] = getPlace(i);
    uv.push((x + right * width) / PICTURE.width);
    uv.push(1 - (y + (1 - up) * height) / PICTURE.height);
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry.index ? geometry.toNonIndexed() : geometry;
}

// Both plates in one shape, which every rickshaw shares.
function createShape() {
  const rear = new THREE.PlaneGeometry(...REAR_SIZE);
  const { uv } = rear.attributes;
  const rearPlaces = Array.from({ length: uv.count }, (_, i) => [uv.getX(i), uv.getY(i)]);
  rear.translate(...REAR_PLACE);
  const front = createFrontPlate();
  const { position } = front.attributes;
  // It is read by somebody who looks backwards, so its left is on the other side.
  const getFrontPlace = (i) => [
    0.5 - position.getX(i) / (2 * FRONT_PLATE.halfWidth),
    0.5 + (position.getY(i) - FRONT_PLATE.up) / (2 * FRONT_PLATE.halfHeight)
  ];
  return mergeGeometries(
    [
      mapPicture(rear, REAR, (i) => rearPlaces[i]),
      mapPicture(front, FRONT, getFrontPlace)
    ].map((geometry) => {
      // Only what both have can be merged.
      for (const name of Object.keys(geometry.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name);
      }
      return geometry;
    })
  );
}

// The number plates on the front and the back of a rickshaw. `plate` is one of shared/numberPlates.js, and `setLook`
// takes a look of shared/looks.js, because electric ones have other colours.
export function createNumberPlates(plate = '') {
  sharedShape ??= createShape();
  let shown = { plate, isElectric: false };
  const { texture, repaint } = createRepaintable(
    PICTURE.width,
    PICTURE.height,
    (context, { plate: text, isElectric }) => {
      drawPlate(context, REAR, text, { isElectric });
      drawPlate(context, FRONT, text, { isOneLine: true, isElectric });
    },
    shown
  );
  // Paints them again, but only if something is different.
  function change(changed) {
    if (Object.entries(changed).every(([name, value]) => shown[name] === value)) return;
    shown = { ...shown, ...changed };
    repaint(shown);
  }
  texture.anisotropy = 4;
  // The same kind of material as the labels of a bike, so the graphics card needs nothing new for it.
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.5,
    alphaTest: 0.5,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(sharedShape, material);
  mesh.name = 'numberPlates';
  mesh.receiveShadow = true;
  return {
    mesh,
    setPlate: (chosen) => change({ plate: chosen }),
    setLook: ({ auto }) => change({ isElectric: isElectricLook(auto) }),
    // Frees the graphics memory. The shape stays, because the others use it too.
    dispose() {
      texture.dispose();
      material.dispose();
    }
  };
}
