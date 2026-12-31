import * as THREE from 'three';
import { patientPause } from '../../patientPause.js';
import { describePoints, findSharedMaterial } from './stillMaterials.js';

// The street is cut into squares this big, in metres. Smaller ones mean more draw calls, and bigger ones more
// triangles that nobody sees.
const SQUARE = 120;
// Triangles between two pauses.
const SLICE = 4000;
// Copies of one shape with more triangles than this together, such as hedges, stay copies to save memory.
const MOST_COPIED = 2500;
// Small things that were only drawn from less than this many metres are now drawn from here. Whatever could be seen from
// further away is always drawn, because that saves a draw call.
const NEARBY = 60;
// Something behind the camera can still throw its shadow into the picture from this many metres away.
const SHADOW_REACH = 50;
// Shaders that only need the points of a shape, wherever it is.
const SAFE_CHANGES = [
  'chosen windows',
  'glow',
  'rooms fitted',
  'rooms painted',
  'wall wear',
  'weather'
];

const IDENTITY = new THREE.Matrix4();
const viewer = new THREE.Vector3();
const viewMatrix = new THREE.Matrix4();
const view = new THREE.Frustum();
const reach = new THREE.Sphere();

// Holds the squares of a street and leaves out those that cannot be seen, with everything in them. It passes for a
// THREE.LOD, and is no THREE.Group, for the reasons given in detailedInstances.js.
class StillStreet extends THREE.Object3D {
  constructor() {
    super();
    this.isLOD = true;
    this.autoUpdate = true;
  }

  // Called by the renderer before drawing. The far end of its view is in the haze.
  update(camera) {
    viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.setFromProjectionMatrix(viewMatrix);
    viewer.setFromMatrixPosition(camera.matrixWorld);
    for (const square of this.children) {
      const { bounds, small } = square.userData;
      reach.set(bounds.center, bounds.radius + SHADOW_REACH);
      square.visible = view.intersectsSphere(reach);
      if (!square.visible) continue;
      for (const { mesh, range } of small) {
        const { center, radius } = mesh.geometry.boundingSphere;
        mesh.visible = viewer.distanceTo(center) - radius < range;
      }
    }
  }
}

// A list of numbers that grows while things are added to it.
function createGrowingList(ArrayType) {
  let list = new ArrayType(3072);
  let length = 0;
  return {
    // Makes room for `count` more numbers. Returns the list and where they begin.
    extend(count) {
      const start = length;
      length += count;
      if (length > list.length) {
        const larger = new ArrayType(Math.max(length, list.length * 2));
        larger.set(list);
        list = larger;
      }
      return { list, start };
    },
    finish: () => list.slice(0, length)
  };
}

// Collects triangles for one mesh. All of them bring the same kinds of numbers for their points as `geometry`.
function createHeap({ geometry, material, range }, castShadow) {
  const lists = Object.entries(geometry.attributes).map(([name, attribute]) => {
    const isDirection = name === 'normal';
    return {
      name,
      size: attribute.itemSize,
      isShare: isDirection || attribute.normalized,
      // Bytes are enough for a direction, and graphics cards read them fastest in fours.
      keptSize: isDirection ? 4 : attribute.itemSize,
      scale: isDirection ? 127 : 1,
      numbers: createGrowingList(isDirection ? Int8Array : attribute.array.constructor)
    };
  });

  // Adds the triangles that the corners `from` to `to` of a shape make. Its positions and normals are already placed.
  function add({ index, attributes }, from, to) {
    for (const { name, size, keptSize, scale, numbers } of lists) {
      const { list, start } = numbers.extend(keptSize * (to - from));
      const { array } = attributes[name];
      if (!index && size === keptSize && scale === 1) {
        list.set(array.subarray(from * size, to * size), start);
        continue;
      }
      let at = start;
      for (let corner = from; corner < to; corner++) {
        const first = (index ? index.array[corner] : corner) * size;
        for (let i = 0; i < size; i++) list[at + i] = array[first + i] * scale;
        at += keptSize;
      }
    }
  }

  function createMesh() {
    const merged = new THREE.BufferGeometry();
    for (const { name, keptSize, isShare, numbers } of lists) {
      const attribute = new THREE.BufferAttribute(numbers.finish(), keptSize, isShare);
      merged.setAttribute(name, attribute);
    }
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  }

  return { add, createMesh, range };
}

// The numbers of all points once a shape has been put in its place.
function placePoints(attributes, matrix) {
  if (matrix.equals(IDENTITY)) return attributes;
  const position = attributes.position.clone().applyMatrix4(matrix);
  const turn = new THREE.Matrix3().getNormalMatrix(matrix);
  return {
    ...attributes,
    position,
    normal: attributes.normal.clone().applyNormalMatrix(turn)
  };
}

// Where all copies of a mesh stand.
function listPlaces(mesh) {
  if (!mesh.isInstancedMesh) return [mesh.matrixWorld];
  return Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(i, matrix);
    return matrix.premultiply(mesh.matrixWorld);
  });
}

// Metres from which a mesh is drawn, for the small things in nearbyOnly.js and shops.js.
function findRange({ parent }) {
  for (let holder = parent; holder; holder = holder.parent) {
    if (!holder.isLOD) continue;
    return (holder.range ?? holder.levels[1].distance) <= NEARBY ? NEARBY : Infinity;
  }
  return Infinity;
}

const countCorners = ({ index, attributes }) => (index ?? attributes.position).count;

// How a mesh can be drawn together with others, as { key, range, material, geometry }, or null if it has to stay as it is.
// Meshes with the same key end up in one.
function describeMesh(mesh) {
  const { geometry, material, castShadow, renderOrder } = mesh;
  // Those that are never culled are put in their places again for every picture.
  if (renderOrder !== 0 || !mesh.frustumCulled || !mesh.receiveShadow) return null;
  const copied = mesh.isInstancedMesh ? (countCorners(geometry) / 3) * mesh.count : 0;
  if (copied > MOST_COPIED) return null;
  const range = findRange(mesh);
  const shared = findSharedMaterial(material);
  if (shared) {
    return {
      key: `${shared.uuid} ${castShadow} ${range}`,
      range,
      material: shared,
      geometry: describePoints(geometry, material)
    };
  }
  const { transparent, alphaTest, userData, type } = material;
  const changes = [...(userData.shaderChanges?.keys() ?? [])];
  const isSafe =
    type === 'MeshStandardMaterial' &&
    !transparent &&
    alphaTest === 0 &&
    changes.every((name) => SAFE_CHANGES.includes(name)) &&
    !mesh.isInstancedMesh &&
    mesh.matrixWorld.equals(IDENTITY);
  if (!isSafe) return null;
  const names = Object.keys(geometry.attributes).sort().join(' ');
  return {
    key: `${material.uuid} ${castShadow} ${range} ${names}`,
    range,
    material,
    geometry
  };
}

// Takes groups away that have nothing in them any more.
function removeEmpty(group) {
  for (const child of [...group.children]) {
    removeEmpty(child);
    const isHolder = child.isGroup || child.isLOD;
    if (isHolder && child.children.length === 0) group.remove(child);
  }
}

// Draws what never moves in `groups` with as few meshes as possible: one for each material in every square of the
// street, where all plain colours share a few materials. Takes the meshes out of the groups and returns what is drawn
// instead, which looks the same. Call it once all materials are finished but before they get their scans, and with
// everything in its place. Pauses now and then, so that the page does not freeze.
export async function gatherStillThings(groups) {
  const squares = new Map();
  let untilPause = SLICE;

  // The heap for something in a square.
  function getHeap(column, row, description, castShadow) {
    const { key } = description;
    const place = `${column},${row}`;
    if (!squares.has(place)) squares.set(place, new Map());
    const heaps = squares.get(place);
    if (!heaps.has(key)) heaps.set(key, createHeap(description, castShadow));
    return heaps.get(key);
  }

  // Shares out one copy of a mesh. Triangles that follow each other are mostly in the same square, so they are added
  // together.
  function addCopy(description, matrix, castShadow) {
    const { index, attributes } = description.geometry;
    const placed = { index, attributes: placePoints(attributes, matrix) };
    const { array } = placed.attributes.position;
    const count = countCorners(description.geometry);
    // The square of a triangle, by one of its axes: 0 for x and 2 for z.
    const getSquare = (corner, axis) => {
      let sum = 0;
      for (let i = corner; i < corner + 3; i++) {
        sum += array[(index ? index.array[i] : i) * 3 + axis];
      }
      return Math.floor(sum / 3 / SQUARE);
    };
    let from = 0;
    let [column, row] = [getSquare(0, 0), getSquare(0, 2)];
    for (let corner = 3; corner <= count; corner += 3) {
      const isEnd = corner === count;
      const nextColumn = isEnd ? column : getSquare(corner, 0);
      const nextRow = isEnd ? row : getSquare(corner, 2);
      if (!isEnd && nextColumn === column && nextRow === row) continue;
      getHeap(column, row, description, castShadow).add(placed, from, corner);
      from = corner;
      column = nextColumn;
      row = nextRow;
    }
    untilPause -= count / 3;
  }

  const meshes = [];
  for (const group of groups) {
    group.updateMatrixWorld(true);
    group.traverse((object) => object.isMesh && meshes.push(object));
  }
  for (const mesh of meshes) {
    const description = describeMesh(mesh);
    if (!description) continue;
    for (const matrix of listPlaces(mesh)) {
      addCopy(description, matrix, mesh.castShadow);
      if (untilPause > 0) continue;
      await patientPause();
      untilPause = SLICE;
    }
    mesh.removeFromParent();
  }
  for (const group of groups) {
    removeEmpty(group);
    if (group.children.length === 0) group.removeFromParent();
  }

  const street = new StillStreet();
  for (const heaps of squares.values()) {
    const square = new THREE.Object3D();
    const drawn = [...heaps.values()].map((heap) => ({
      mesh: heap.createMesh(),
      range: heap.range
    }));
    square.add(...drawn.map(({ mesh }) => mesh));
    square.userData.small = drawn.filter(({ range }) => range < Infinity);
    const bounds = new THREE.Sphere().makeEmpty();
    for (const { geometry } of square.children) bounds.union(geometry.boundingSphere);
    square.userData.bounds = bounds;
    street.add(square);
    await patientPause();
  }
  return street;
}
