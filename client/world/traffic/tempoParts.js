import * as THREE from 'three';
import { TEMPO } from './tempoShape.js';

// Tools to put the picture of the tempos on its parts.

const CORNERS_OF_FACE = 4;
const INDEXES_OF_FACE = 6;
// The faces of a box, in the order of THREE.BoxGeometry.
const FACES = ['right', 'left', 'top', 'bottom', 'back', 'front'];

// Shows `region` on a geometry, by turning its own places from 0 to 1 into the part [left, bottom, right, top].
export function showPicture(geometry, region, [left, bottom, right, top] = [0, 0, 1, 1]) {
  const { uv } = geometry.attributes;
  const places = Array.from({ length: uv.count }, (_, i) =>
    TEMPO.atlas.getUv(
      region,
      left + uv.getX(i) * (right - left),
      bottom + uv.getY(i) * (top - bottom)
    )
  );
  return geometry.setAttribute(
    'carUv',
    new THREE.Float32BufferAttribute(places.flat(), 2)
  );
}

// A box around the origin that shows a part of the picture on each of its faces. `regions` has their names by face,
// or for all of the `sides`. Faces without one are left out.
export function createPicturedBox([width, height, depth], regions) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const { uv } = geometry.attributes;
  const places = new Float32Array(uv.count * 2);
  const index = [];
  FACES.forEach((face, i) => {
    const isSide = face !== 'top' && face !== 'bottom';
    const region = regions[face] ?? (isSide ? regions.sides : undefined);
    if (!region) return;
    const first = i * INDEXES_OF_FACE;
    index.push(...geometry.index.array.slice(first, first + INDEXES_OF_FACE));
    for (let corner = 0; corner < CORNERS_OF_FACE; corner++) {
      const at = i * CORNERS_OF_FACE + corner;
      places.set(TEMPO.atlas.getUv(region, uv.getX(at), uv.getY(at)), at * 2);
    }
  });
  geometry.setIndex(index);
  geometry.clearGroups();
  return geometry.setAttribute('carUv', new THREE.BufferAttribute(places, 2));
}
