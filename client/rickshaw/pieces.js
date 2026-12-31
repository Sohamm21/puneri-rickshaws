import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeParts } from '../geometry.js';
import { bakeParts } from '../recolour.js';
import { FITTINGS } from './materials.js';

// All shapes that `parts` list under a name.
const collect = (parts, name) => parts.flatMap((part) => part[name] ?? []);

// The same triangles seen from their other side.
function turnOver(geometry) {
  const turned = geometry.clone();
  const { position, normal } = turned.attributes;
  for (const { array } of [position, normal]) {
    // Swaps the last two corners of every triangle.
    for (let i = 0; i < array.length; i += 9) {
      const corner = array.slice(i + 3, i + 6);
      array.copyWithin(i + 3, i + 6, i + 9);
      array.set(corner, i + 6);
    }
  }
  for (let i = 0; i < normal.array.length; i++) normal.array[i] *= -1;
  return turned;
}

// Panes that are seen from both sides. Those that are seen from inside come first, because they are always behind the
// others. A double-sided material needs two draw calls for that.
function createPanes(geometries) {
  const outsides = mergeGeometries(
    geometries.map((geometry) => {
      const pane = geometry.toNonIndexed();
      pane.deleteAttribute('uv');
      return pane;
    })
  );
  return mergeGeometries([turnOver(outsides), outsides]);
}

// Merges parts of the rickshaw into one mesh for each of the `materials` of materials.js, and all FITTINGS into a single
// one. Its shape can be painted with recolour.js.
export function mergePieces({ fittings, glass, ...materials }, parts) {
  const group = mergeParts(materials, parts);
  const baked = Object.entries(FITTINGS).flatMap(([name, paint]) =>
    collect(parts, name).map((geometry) => ({ geometry, name, ...paint }))
  );
  if (baked.length > 0) group.add(new THREE.Mesh(bakeParts(baked), fittings));
  const panes = glass ? collect(parts, 'glass') : [];
  if (panes.length > 0) group.add(new THREE.Mesh(createPanes(panes), glass));
  return group;
}
