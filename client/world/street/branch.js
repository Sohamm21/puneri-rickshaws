import * as THREE from 'three';
import { loft } from '../../geometry.js';

const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);

// A round, open-ended branch along [x, y, z] points, with one radius per point. `lobes` from 0 to 1
// per point makes it bulge out in ridges, as at the foot of an old trunk.
export function branch(points, radii, sides, lobes = null) {
  const first = new THREE.Vector3(...points[0]);
  const axis = new THREE.Vector3(...points.at(-1)).sub(first).normalize();
  const right = new THREE.Vector3()
    .crossVectors(axis, Math.abs(axis.y) > 0.7 ? ACROSS : UP)
    .normalize();
  const forward = new THREE.Vector3().crossVectors(axis, right);
  return loft(
    points.map(([x, y, z], row) =>
      Array.from({ length: sides + 1 }, (_, side) => {
        const angle = (-side / sides) * Math.PI * 2;
        const ridge = lobes ? 1 + lobes[row] * Math.cos(angle * 3 + 1) : 1;
        const across = Math.cos(angle) * radii[row] * ridge;
        const along = Math.sin(angle) * radii[row] * ridge;
        return [
          x + right.x * across + forward.x * along,
          y + right.y * across + forward.y * along,
          z + right.z * across + forward.z * along
        ];
      })
    )
  );
}
