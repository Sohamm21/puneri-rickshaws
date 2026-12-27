import * as THREE from 'three';

const BACK_GROUP = 5;

// A box standing against a wall and facing +z, without the back that nobody can see.
export function wallBox(width, height, depth, x, y, z) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const back = geometry.groups[BACK_GROUP];
  const index = [...geometry.index.array];
  index.splice(back.start, back.count);
  geometry.setIndex(index);
  geometry.clearGroups();
  return geometry.translate(x, y, z);
}
