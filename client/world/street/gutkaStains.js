import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LITTER, STREET } from '../../../shared/config.js';
import { lerp } from '../../../shared/math.js';
import { placeCornerStains } from '../../../shared/street/cornerStains.js';
import { placeStains } from '../../../shared/street/litter.js';
import { loft } from '../../geometry.js';
import { createGutkaTexture, findOnGutka } from './gutkaPictures.js';
import { createNearbyOnly } from './nearbyOnly.js';

const CELL_SIZE = 28;
// Metres in front of the wall, so that the two do not flicker through each other.
const OFF_WALL = 0.02;
const KERB_FACE = { bottom: 0.035, top: 0.155 };
// The others are measured from the road.
const ON_FOOTPATH = ['lamp', 'board', 'ground'];
const LAMP_WRAP = { radius: 0.125, reach: 1.1, bottom: 0.15, height: 0.5, pieces: 4 };

// Rows of points that face +z, with a picture on them. `placeAt` turns a place on the stain, from
// 0 to 1 across and up, into a point, and `findPicture` into a place on the texture.
function createPatch(pieces, placeAt, findPicture) {
  const grid = [1, 0].map((up) =>
    Array.from({ length: pieces + 1 }, (_, i) => [i / pieces, up])
  );
  const uvs = grid.flat().flatMap(([across, up]) => findPicture(across, up));
  return loft(
    grid.map((row) => row.map(([across, up]) => placeAt(across, up)))
  ).setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
}

// Something flat on a wall, `width` metres wide.
function createFlat(width, bottom, top, findPicture) {
  return createPatch(
    1,
    (across, up) => [(across - 0.5) * width, lerp(bottom, top, up), OFF_WALL],
    findPicture
  );
}

// The shape of a stain from litter.js or cornerStains.js, facing +z with its foot on the ground.
function createShape({ surface, size, shape, width, height, isCornerLeft }) {
  const variant = shape < 0.5 ? 0 : 1;
  const findSpit = (across, up) => findOnGutka('spit', variant, across, up);
  if (surface === 'corner') {
    return createFlat(width, 0, height, (across, up) =>
      findOnGutka('corner', variant, isCornerLeft ? across : 1 - across, up)
    );
  }
  if (surface === 'lamp') {
    const { radius, reach, bottom, height: tall, pieces } = LAMP_WRAP;
    return createPatch(
      pieces,
      (across, up) => {
        const angle = lerp(-reach, reach, across);
        return [Math.sin(angle) * radius, bottom + up * tall, Math.cos(angle) * radius];
      },
      findSpit
    );
  }
  if (surface === 'kerb') {
    return createFlat(lerp(0.3, 0.6, size), KERB_FACE.bottom, KERB_FACE.top, findSpit);
  }
  if (surface === 'board') return createFlat(0.8, 0.36, 1, findSpit);
  if (surface === 'ground') {
    const across = lerp(0.35, 0.6, size);
    return createFlat(across, -across / 2, across / 2, findSpit).rotateX(-Math.PI / 2);
  }
  const wide = lerp(0.5, 0.9, size);
  return createFlat(wide, 0, wide * 0.8, findSpit);
}

// All the dried gutka: in the corners of walls, and here and there on kerbs, lamp posts and lane
// walls. `buildings` and `fronts` are as in cornerStains.js.
export function createGutkaStains(map, buildings, fronts) {
  const cells = new Map();
  for (const stain of [
    ...placeStains(map),
    ...placeCornerStains(map, buildings, fronts)
  ]) {
    const { x, z, yaw, surface } = stain;
    const bottom = ON_FOOTPATH.includes(surface) ? STREET.footpathHeight : 0;
    const key = `${Math.floor(x / CELL_SIZE)},${Math.floor(z / CELL_SIZE)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(createShape(stain).rotateY(yaw).translate(x, bottom, z));
  }
  const material = new THREE.MeshStandardMaterial({
    map: createGutkaTexture(),
    transparent: true,
    depthWrite: false,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  // It lies flat on the wall, so its shadow could not be seen anyway.
  material.userData.castsNoShadow = true;
  const meshes = [...cells.values()].map(
    (shapes) => new THREE.Mesh(mergeGeometries(shapes), material)
  );
  return createNearbyOnly(meshes, LITTER.stains.range);
}
