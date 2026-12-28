import * as THREE from 'three';

const viewer = new THREE.Vector3();
const centre = new THREE.Vector3();

// The sphere around a mesh, or around all copies of an instanced one. Computed when first needed.
function getBounds(mesh) {
  const owner = mesh.isInstancedMesh ? mesh : mesh.geometry;
  if (!owner.boundingSphere) owner.computeBoundingSphere();
  return owner.boundingSphere;
}

// Shows its meshes only while the camera is within `range` metres of them. It passes for a
// THREE.LOD, and is no THREE.Group, for the reasons given in detailedInstances.js.
class NearbyOnly extends THREE.Object3D {
  constructor(meshes, range) {
    super();
    this.isLOD = true;
    this.autoUpdate = true;
    this.range = range;
    meshes.forEach(getBounds);
    if (meshes.length > 0) this.add(...meshes);
  }

  // Called by the renderer before drawing.
  update(camera) {
    viewer.setFromMatrixPosition(camera.matrixWorld);
    for (const mesh of this.children) {
      const boundingSphere = getBounds(mesh);
      centre.copy(boundingSphere.center).applyMatrix4(mesh.matrixWorld);
      mesh.visible = viewer.distanceTo(centre) - boundingSphere.radius < this.range;
    }
  }
}

export function createNearbyOnly(meshes, range) {
  return new NearbyOnly(meshes, range);
}
