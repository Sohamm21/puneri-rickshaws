import * as THREE from 'three';

const viewer = new THREE.Vector3();
const centre = new THREE.Vector3();

// Shows its meshes only while the camera is within `range` metres of them. It passes for a
// THREE.LOD, and is no THREE.Group, for the reasons given in detailedInstances.js.
class NearbyOnly extends THREE.Object3D {
  constructor(meshes, range) {
    super();
    this.isLOD = true;
    this.autoUpdate = true;
    this.range = range;
    for (const { geometry } of meshes) geometry.computeBoundingSphere();
    if (meshes.length > 0) this.add(...meshes);
  }

  // Called by the renderer before drawing.
  update(camera) {
    viewer.setFromMatrixPosition(camera.matrixWorld);
    for (const mesh of this.children) {
      const { boundingSphere } = mesh.geometry;
      centre.copy(boundingSphere.center).applyMatrix4(mesh.matrixWorld);
      mesh.visible = viewer.distanceTo(centre) - boundingSphere.radius < this.range;
    }
  }
}

export function createNearbyOnly(meshes, range) {
  return new NearbyOnly(meshes, range);
}
