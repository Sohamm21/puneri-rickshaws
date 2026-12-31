import * as THREE from 'three';
import { getPlacementMatrix } from './geometry.js';

const VEHICLE_REACH = 3.5;
// A copy goes back to a more detailed model only this much closer than it left it, so one that
// keeps pace with the camera does not switch to and fro.
const RETURN_SHARE = 0.85;

const LEVEL = { pitch: 0, roll: 0 };

const viewMatrix = new THREE.Matrix4();
const view = new THREE.Frustum();
const viewer = new THREE.Vector3();
const bounds = new THREE.Sphere();

// Instanced copies of one model, sharing a single list of positions between its meshes.
function createLevel(
  { model, upTo = Infinity },
  capacity,
  { isMoving, isRocking, hasOwnLooks }
) {
  const matrices = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity * 16),
    16
  );
  matrices.setUsage(THREE.DynamicDrawUsage);
  // Metres travelled, which rollingWheels.js turns wheels by.
  const rolled = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  rolled.setUsage(THREE.DynamicDrawUsage);
  // Radians nose up and right side up, by which rockingBody.js leans a body above its wheels.
  const sway = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  sway.setUsage(THREE.DynamicDrawUsage);
  // Four numbers for each copy, which its shader knows what to do with.
  const looks = new THREE.InstancedBufferAttribute(
    new Float32Array(hasOwnLooks ? capacity * 4 : 0),
    4
  );
  looks.setUsage(THREE.DynamicDrawUsage);
  const meshes = model.children.map(({ geometry, material, customDepthMaterial }) => {
    if (hasOwnLooks) geometry.setAttribute('ownLook', looks);
    if (isRocking) geometry.setAttribute('sway', sway);
    if (isMoving) geometry.setAttribute('rolled', rolled);
    const mesh = new THREE.InstancedMesh(geometry, material, 0);
    mesh.instanceMatrix = matrices;
    mesh.customDepthMaterial = customDepthMaterial;
    // Each copy is checked against the view instead.
    mesh.frustumCulled = false;
    return mesh;
  });
  return { matrices, rolled, sway, looks, meshes, upTo, count: 0 };
}

// Many copies of one thing, each drawn with the model that suits its distance and only if it is
// in view. It passes for a THREE.LOD, so the renderer calls `update` before drawing. It must not
// be a THREE.Group, because the renderer never updates those.
class DetailedInstances extends THREE.Object3D {
  constructor(levels, placements, { reach, ...kind }) {
    super();
    this.isLOD = true;
    this.autoUpdate = true;
    this.reach = reach;
    this.hasOwnLooks = kind.hasOwnLooks;
    this.places = placements.map((placement) => ({
      centre: new THREE.Vector3(placement.x, placement.y ?? 0, placement.z),
      matrix: getPlacementMatrix(placement).toArray(),
      travelled: 0,
      sway: LEVEL,
      ownLook: placement.ownLook,
      isHidden: false,
      levelIndex: null
    }));
    this.detailLevels = levels.map((level) =>
      createLevel(level, placements.length, kind)
    );
    this.add(...this.detailLevels.flatMap(({ meshes }) => meshes));
  }

  // Puts copy number `index` somewhere else. `travelled` is how far its wheels have rolled, and
  // `sway` { pitch, roll } how far its body leans above them.
  moveCopy(index, { travelled = 0, sway = LEVEL, isHidden = false, ...placement }) {
    const place = this.places[index];
    place.centre.set(placement.x, placement.y ?? 0, placement.z);
    getPlacementMatrix(placement).toArray(place.matrix);
    place.travelled = travelled;
    place.sway = sway;
    place.isHidden = isHidden;
  }

  // Picks the model for one copy, preferring the one it already has.
  chooseLevel(place, distance) {
    const chosen = this.detailLevels.findIndex(({ upTo }) => distance < upTo);
    const isReturning = place.levelIndex !== null && chosen < place.levelIndex;
    const isCloseEnough = distance < this.detailLevels[chosen].upTo * RETURN_SHARE;
    if (!isReturning || isCloseEnough) place.levelIndex = chosen;
    return this.detailLevels[place.levelIndex];
  }

  // Sorts every copy into its level, leaving out the ones the camera cannot see.
  update(camera) {
    viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.setFromProjectionMatrix(viewMatrix);
    viewer.setFromMatrixPosition(camera.matrixWorld);
    for (const level of this.detailLevels) level.count = 0;
    for (const place of this.places) {
      const { centre, matrix, travelled, sway, ownLook, isHidden } = place;
      if (isHidden || !view.intersectsSphere(bounds.set(centre, this.reach))) continue;
      const distance = viewer.distanceTo(centre);
      const level = this.chooseLevel(place, distance);
      level.matrices.array.set(matrix, level.count * 16);
      level.rolled.array[level.count] = travelled;
      level.sway.setXY(level.count, sway.pitch, sway.roll);
      if (this.hasOwnLooks) level.looks.array.set(ownLook, level.count * 4);
      level.count++;
    }
    for (const { matrices, rolled, sway, looks, meshes, count } of this.detailLevels) {
      if (this.hasOwnLooks) looks.needsUpdate = true;
      rolled.needsUpdate = true;
      sway.needsUpdate = true;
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
// so nothing in view disappears. Copies with wheels that roll need `isMoving`, and those with a
// body that rocks need `isRocking`. With `hasOwnLooks` each placement also has an `ownLook`, four numbers that the
// shader of the model gets.
export function createDetailedInstances(
  levels,
  placements,
  { reach = VEHICLE_REACH, isMoving = false, isRocking = false, hasOwnLooks = false } = {}
) {
  return new DetailedInstances(levels, placements, {
    reach,
    isMoving,
    isRocking,
    hasOwnLooks
  });
}
