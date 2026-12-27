import * as THREE from 'three';
import { getPlacementMatrix } from './geometry.js';

const VEHICLE_REACH = 3.5;

const viewMatrix = new THREE.Matrix4();
const view = new THREE.Frustum();
const viewer = new THREE.Vector3();
const bounds = new THREE.Sphere();

// Instanced copies of one model, sharing a single list of positions between its meshes.
function createLevel({ model, upTo = Infinity }, capacity) {
  const matrices = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity * 16),
    16
  );
  matrices.setUsage(THREE.DynamicDrawUsage);
  const meshes = model.children.map(({ geometry, material }) => {
    const mesh = new THREE.InstancedMesh(geometry, material, 0);
    mesh.instanceMatrix = matrices;
    // Each copy is checked against the view instead.
    mesh.frustumCulled = false;
    return mesh;
  });
  return { matrices, meshes, upTo, count: 0 };
}

// Many copies of one thing, each drawn with the model that suits its distance and only if it is
// in view. It passes for a THREE.LOD, so the renderer calls `update` before drawing. It must not
// be a THREE.Group, because the renderer never updates those.
class DetailedInstances extends THREE.Object3D {
  constructor(levels, placements, reach) {
    super();
    this.isLOD = true;
    this.autoUpdate = true;
    this.reach = reach;
    this.places = placements.map((placement) => ({
      centre: new THREE.Vector3(placement.x, placement.y ?? 0, placement.z),
      matrix: getPlacementMatrix(placement).toArray()
    }));
    this.detailLevels = levels.map((level) => createLevel(level, placements.length));
    this.add(...this.detailLevels.flatMap(({ meshes }) => meshes));
  }

  // Sorts every copy into its level, leaving out the ones the camera cannot see.
  update(camera) {
    viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.setFromProjectionMatrix(viewMatrix);
    viewer.setFromMatrixPosition(camera.matrixWorld);
    for (const level of this.detailLevels) level.count = 0;
    for (const { centre, matrix } of this.places) {
      if (!view.intersectsSphere(bounds.set(centre, this.reach))) continue;
      const distance = viewer.distanceTo(centre);
      const level = this.detailLevels.find(({ upTo }) => distance < upTo);
      level.matrices.array.set(matrix, level.count * 16);
      level.count++;
    }
    for (const { matrices, meshes, count } of this.detailLevels) {
      matrices.clearUpdateRanges();
      matrices.addUpdateRange(0, count * 16);
      matrices.needsUpdate = true;
      for (const mesh of meshes) {
        mesh.count = count;
        mesh.visible = count > 0;
      }
    }
  }
}

// Draws one copy per placement of { x, y, z, yaw, roll, scale }. `levels` lists models from the
// most to the least detailed as { model, upTo }, where `upTo` is how many metres away it is used.
// The last one has no limit. `reach` is how far each copy and its shadow stretch from its middle,
// so nothing in view disappears.
export function createDetailedInstances(
  levels,
  placements,
  { reach = VEHICLE_REACH } = {}
) {
  return new DetailedInstances(levels, placements, reach);
}
