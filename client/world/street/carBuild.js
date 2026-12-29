import * as THREE from 'three';

const add = (total, value) => total + value;

// Tools to build parts that lie on the outside of a car.

// Finds places on the car, `lift` metres off its bodywork, with all of its steps.
export function createPlacer(surface, relief) {
  return function place(column, y, lift = 0) {
    const row = surface.findRow(y);
    const point = surface.getPointInRow(column, row);
    const normal = surface.getNormalInRow(column, row);
    const out = lift + relief.getAt(column, point);
    return point.map((value, axis) => value + normal[axis] * out);
  };
}

// Leaves out triangles with two corners in one place, which come from sheets that end in a point.
function dropFlatTriangles(points, index) {
  const areApart = (a, b) =>
    points[a].some((value, axis) => Math.abs(value - points[b][axis]) > 1e-6);
  const kept = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3);
    if (areApart(a, b) && areApart(b, c) && areApart(c, a)) kept.push(a, b, c);
  }
  return kept;
}

// A mesh from points [x, y, z], corners by number, and a place in the car's picture for each point.
export function createMesh(points, index, uvs = null) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  if (uvs) {
    geometry.setAttribute('carUv', new THREE.Float32BufferAttribute(uvs.flat(), 2));
  }
  geometry.setIndex(dropFlatTriangles(points, index));
  geometry.computeVertexNormals();
  return geometry;
}

// The corners of the sheet between rows of equally many points. It faces the viewer who sees the rows from the
// bottom up and their points from right to left.
export function connectRows(rowCount, columnCount, first = 0) {
  const index = [];
  for (let row = 0; row < rowCount - 1; row++) {
    for (let column = 0; column < columnCount - 1; column++) {
      const at = first + row * columnCount + column;
      const above = at + columnCount;
      index.push(at, above, at + 1, above, above + 1, at + 1);
    }
  }
  return index;
}

// The same part on the other side of the car.
export function mirror(geometry) {
  const mirrored = geometry.clone().scale(-1, 1, 1);
  const { array } = mirrored.index;
  for (let i = 0; i < array.length; i += 3) {
    [array[i], array[i + 1]] = [array[i + 1], array[i]];
  }
  return mirrored;
}

export const createPair = (geometry) => [mirror(geometry), geometry];

// Spreads `count` points evenly along a closed outline.
export function spreadPoints(outline, count) {
  const ends = outline.map((from, i) => [from, outline[(i + 1) % outline.length]]);
  const lengths = ends.map(([from, to]) => Math.hypot(to[0] - from[0], to[1] - from[1]));
  const total = lengths.reduce(add);
  let side = 0;
  let passed = 0;
  return Array.from({ length: count }, (_, i) => {
    const wanted = (i / count) * total;
    while (passed + lengths[side] < wanted) passed += lengths[side++];
    const share = (wanted - passed) / lengths[side];
    const [from, to] = ends[side];
    return from.map((value, axis) => value + (to[axis] - value) * share);
  });
}

const subtract = (a, b) => a.map((value, axis) => value - b[axis]);

// A trim along `path`, a list of [column, height]. `width` is its size across and `rise` how far it stands out.
export function createTrim(place, path, { width, rise, isClosed = false }) {
  const profile = [
    [-0.5, -0.006],
    [-0.36, rise],
    [0.36, rise],
    [0.5, -0.006]
  ];
  const last = path.length - 1;
  const pick = (i) => {
    if (isClosed) return path[(i + path.length) % path.length];
    return path[Math.min(last, Math.max(0, i))];
  };
  const stops = isClosed ? [...path, path[0]] : path;
  const points = stops.flatMap(([column, y], i) => {
    const middle = place(column, y);
    const outwards = new THREE.Vector3(...subtract(place(column, y, 1), middle));
    const along = new THREE.Vector3(
      ...subtract(place(...pick(i + 1)), place(...pick(i - 1)))
    );
    const across = outwards.clone().cross(along).normalize();
    return profile.map(([side, lift]) =>
      middle.map(
        (value, axis) =>
          value +
          across.getComponent(axis) * side * width +
          outwards.getComponent(axis) * lift
      )
    );
  });
  return createMesh(points, connectRows(stops.length, profile.length));
}
