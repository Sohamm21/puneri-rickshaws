import * as THREE from 'three';
import { LITTER, STREET } from '../../../shared/config.js';
import { placeLitter, placeStains } from '../../../shared/map/litter.js';
import { createNearbyOnly } from './nearbyOnly.js';
import { createLitterTexture } from './litterPictures.js';
import { buildPiece, buildStain } from './litterShapes.js';
import { addLitterWind } from './litterWind.js';
import { HEIGHTS } from './surfaces.js';

const CELL_SIZE = 28;
// Keeps flat pieces clear of the ground, and of the cracks and stains painted on it.
const LIFT = 0.012;
// Fine leaves would otherwise vanish in small pictures.
const ALPHA_TEST = 0.35;

// How high the ground is drawn at x, z, which is a little above where wheels touch it.
export function getDrawnHeight({ road, surfaceHeightAt }, x, z) {
  const height = surfaceHeightAt(x, z);
  if (Math.abs(road.nearest(x, z).offset) < STREET.roadHalfWidth) {
    return Math.max(height + HEIGHTS.road, HEIGHTS.parking);
  }
  return Math.max(height, HEIGHTS.sideStreet);
}

// Turns pieces that lie near each other into one mesh.
function createCell(pieces, material) {
  const positions = [];
  const uvs = [];
  const middles = [];
  for (const { x, y, z, yaw, shape, corners, light } of pieces) {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    for (const { at, uv } of corners) {
      positions.push(
        x + at[0] * cos + at[2] * sin,
        y + at[1],
        z - at[0] * sin + at[2] * cos
      );
      uvs.push(...uv);
      middles.push(x, z, light, shape);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('piece', new THREE.Float32BufferAttribute(middles, 4));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

// Shares pieces out between squares of the map.
function groupByCell(pieces) {
  const cells = new Map();
  for (const piece of pieces) {
    const key = `${Math.floor(piece.x / CELL_SIZE)},${Math.floor(piece.z / CELL_SIZE)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(piece);
  }
  return [...cells.values()];
}

// All the small litter and the gutka stains. `garbage` comes from garbage.js, and `snackShops` are
// the shops that sell tea and snacks. `update` lets passing vehicles blow light pieces about.
export function createLitter(map, garbage, snackShops) {
  const material = new THREE.MeshStandardMaterial({
    map: createLitterTexture(),
    alphaTest: ALPHA_TEST,
    side: THREE.DoubleSide,
    roughness: 0.85
  });
  // It lies flat, so its shadow could not be seen anyway.
  material.userData.castsNoShadow = true;
  const update = addLitterWind(material, map.road);
  const pieces = placeLitter(map, garbage, snackShops).map((piece) => ({
    ...piece,
    ...buildPiece(piece),
    y: getDrawnHeight(map, piece.x, piece.z) + LIFT
  }));
  const stains = placeStains(map).map((stain) => ({
    ...stain,
    ...buildStain(stain),
    y: stain.surface === 'lamp' ? STREET.footpathHeight : 0
  }));
  const meshes = groupByCell([...pieces, ...stains]).map((cell) =>
    createCell(cell, material)
  );
  return { group: createNearbyOnly(meshes, LITTER.fade[1]), update };
}
