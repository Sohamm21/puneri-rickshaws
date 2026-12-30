import * as THREE from 'three';
import { createCanvasTexture, getBlankTexture } from '../canvasTexture.js';

// Hand-painted and woven pictures that lie on a vehicle like a second skin. All pictures of one look are on one sheet,
// which every vehicle with this look shares.

const textures = new Map();

// The picture `name`, `size` pixels wide and high, painted by `paint(context)` when it is first needed.
export function getSheet(name, size, paint) {
  if (!textures.has(name)) {
    const texture = createCanvasTexture(size, size, paint);
    texture.anisotropy = 8;
    textures.set(name, texture);
  }
  return textures.get(name);
}

// Paints one region { x, y, width, height } of a sheet that is `sheetSize` metres wide. Within `draw(context)` one unit
// is a metre, y goes up and [0, 0] is the lower left corner. Nothing gets out of the region.
export function paintRegion(context, sheetSize, { x, y, width, height }, draw) {
  const scale = context.canvas.width / sheetSize;
  context.save();
  context.setTransform(scale, 0, 0, -scale, x * scale, (y + height) * scale);
  context.beginPath();
  context.rect(0, 0, width, height);
  context.clip();
  draw(context);
  context.restore();
}

// A skin over part of a vehicle, which shows a region of a sheet. `pointAt(across, up)` gives its [x, y, z] for metres
// within the region, `acrossAt` and `upAt` list where it bends, and `getPlace(across)` is the place in the region if
// the picture repeats.
export function createSkin(
  sheetSize,
  region,
  { acrossAt, upAt, pointAt, getPlace = (across) => across }
) {
  const columns = acrossAt.length;
  const positions = [];
  const uvs = [];
  const index = [];
  upAt.forEach((up, row) =>
    acrossAt.forEach((across, column) => {
      positions.push(...pointAt(across, up));
      uvs.push(
        (region.x + getPlace(across)) / sheetSize,
        1 - (region.y + region.height - up) / sheetSize
      );
      if (row === 0 || column === 0) return;
      const last = row * columns + column;
      const below = last - columns;
      index.push(below - 1, below, last - 1, below, last, last - 1);
    })
  );
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  skin.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  skin.setIndex(index);
  skin.computeVertexNormals();
  return skin;
}

// Evenly spread numbers from one to another, both included.
export function spread(from, to, pieces) {
  return Array.from({ length: pieces + 1 }, (_, i) => from + ((to - from) * i) / pieces);
}

// The material of a skin. It has no thickness, so it is drawn on top of what it lies on.
export function createSkinMaterial() {
  return new THREE.MeshStandardMaterial({
    map: getBlankTexture(),
    transparent: true,
    depthWrite: false,
    roughness: 0.45,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
}
