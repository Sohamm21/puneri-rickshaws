import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

// Plain five-sided rod between two points, open at the ends. Street furniture is repeated hundreds of times,
// so it uses this instead of the smoother `limb`.
export function pole(from, to, radius, endRadius = radius) {
  const start = new THREE.Vector3(...from);
  const direction = new THREE.Vector3(...to).sub(start);
  const length = direction.length();
  const middle = start.addScaledVector(direction, 0.5);
  return new THREE.CylinderGeometry(endRadius, radius, length, 5, 1, true)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
    .translate(middle.x, middle.y, middle.z);
}
