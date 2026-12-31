import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasFinishes, setFinish, useFinishes } from './finishes.js';
import { clamp, lerp } from '../shared/math.js';

const UP = new THREE.Vector3(0, 1, 0);

export function box(width, height, depth, x, y, z) {
  return new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
}

export function cushion(width, height, depth, x, y, z) {
  return new RoundedBoxGeometry(width, height, depth, 3, 0.05).translate(x, y, z);
}

export function sphere(radius, x, y, z) {
  return new THREE.SphereGeometry(radius, 14, 10).translate(x, y, z);
}

// Cylinder lying along the z axis, for lamps.
export function disc(radius, depth, x, y, z) {
  return new THREE.CylinderGeometry(radius, radius, depth, 18)
    .rotateX(Math.PI / 2)
    .translate(x, y, z);
}

export function limb(from, to, radius, { capSegments = 3, sides = 8 } = {}) {
  const start = new THREE.Vector3(...from);
  const direction = new THREE.Vector3(...to).sub(start);
  const length = direction.length();
  const middle = start.addScaledVector(direction, 0.5);
  return new THREE.CapsuleGeometry(radius, length, capSegments, sides)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
    .translate(middle.x, middle.y, middle.z);
}

export function tube(points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, points.length * 5, radius, 6);
}

// Smooth surface through rows that all have the same number of [x, y, z] points.
export function loft(rows) {
  const columns = rows[0].length;
  const index = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = r * columns + c;
      const b = a + columns;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Points of a rounded arch from (-1, 0) over (0, 1) to (1, 0). Lower roundness is boxier.
export function arch(roundness, segments = 20) {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const angle = Math.PI * (1 - i / segments);
    const cos = Math.cos(angle);
    return [
      Math.sign(cos) * Math.abs(cos) ** roundness,
      Math.max(0, Math.sin(angle)) ** roundness
    ];
  });
}

// Bodywork that curves around the front or back, going from sideZ at the sides to endZ in the middle.
export function wrap(levels, roundness) {
  const profile = arch(roundness);
  return loft(
    levels.map(({ y, halfWidth, sideZ, endZ }) =>
      profile.map(([across, out]) => [across * halfWidth, y, lerp(sideZ, endZ, out)])
    )
  );
}

// Flat end panel joined to both sides by round corners. Uses the same levels as `wrap`.
export function roundedEnd(levels, cornerSegments = 8) {
  const angles = Array.from(
    { length: cornerSegments + 1 },
    (_, i) => (i / cornerSegments) * (Math.PI / 2)
  );
  return loft(
    levels.map(({ y, halfWidth, sideZ, endZ }) => {
      const radius = endZ - sideZ;
      const corner = angles.map((angle) => ({
        x: halfWidth - radius + radius * Math.cos(angle),
        z: sideZ + radius * Math.sin(angle)
      }));
      return [
        ...corner.map(({ x, z }) => [-x, y, z]),
        ...corner.reverse().map(({ x, z }) => [x, y, z])
      ];
    })
  );
}

// Height of a quarter circle, rising from 0 at the edge to 1 at one radius in.
export function quarterCircle(distance, radius) {
  const remaining = 1 - clamp(distance / radius, 0, 1);
  return Math.sqrt(1 - remaining ** 2);
}

// Side bodywork as a smooth grid. `pointAt(along, up)` takes values from 0 to 1 and returns
// { x, y, z }. Points bunch up near the edges, where the surface curves most.
export function curvedPanel(pointAt, columns, rows) {
  const spread = (i, count) => (1 - Math.cos((i / count) * Math.PI)) / 2;
  return loft(
    Array.from({ length: columns + 1 }, (_, column) =>
      Array.from({ length: rows + 1 }, (_, row) => {
        const { x, y, z } = pointAt(spread(column, columns), spread(row, rows));
        return [x, y, z];
      })
    )
  );
}

// Side outline given as [z, y] points, stretched to `width` across x.
export function sideProfile(points, width, bevel = 0) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = width - bevel * 2;
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1
  })
    .rotateY(-Math.PI / 2)
    .translate(depth / 2, 0, 0);
}

// Merging needs every geometry to have the same layout.
function toMergeable(geometry) {
  const mergeable = geometry.index ? geometry.toNonIndexed() : geometry;
  mergeable.deleteAttribute('uv');
  return mergeable;
}

// Each part lists its geometries by material name, such as { paint: [...], trim: [...] }.
// One mesh per material keeps draw calls low on phones.
export function mergeParts(materials, parts) {
  const group = new THREE.Group();
  for (const [name, material] of Object.entries(materials)) {
    const geometries = parts.flatMap((part) => part[name] ?? []).map(toMergeable);
    if (geometries.length > 0) {
      group.add(new THREE.Mesh(mergeGeometries(geometries), material));
    }
  }
  return group;
}

// What only some parts of a model have: `axle` for wheels that turn, `carUv` for a place in a picture, and `own` for
// what is different on each scooter.
const OPTIONAL_ATTRIBUTES = ['axle', 'carUv', 'own'];

// Merging needs the same attributes everywhere, so geometries without an optional one get zeros if any other one has
// it.
function fillInAttributes(geometries) {
  for (const name of OPTIONAL_ATTRIBUTES) {
    if (!geometries.some(({ attributes }) => attributes[name])) continue;
    for (const geometry of geometries) {
      if (geometry.attributes[name]) continue;
      const { count } = geometry.attributes.position;
      geometry.setAttribute(
        name,
        new THREE.BufferAttribute(new Float32Array(count * 2), 2)
      );
    }
  }
  return geometries;
}

// Like `mergeParts`, but bakes plain colours into one mesh. Best for small things repeated many
// times, because each one then costs a single draw call. A geometry can carry a `shade` attribute
// that darkens its colour from point to point. Parts listed in finishes.js, such as glass or
// chrome, shine like the real thing, and `roughness` is for all the others.
export function mergeColoured(colours, parts, roughness = 0.85) {
  const isMixed = hasFinishes(Object.keys(colours));
  // Where each part lies in the mesh, for recolour.js.
  const ranges = [];
  let start = 0;
  const geometries = Object.entries(colours).flatMap(([name, value]) => {
    const colour = new THREE.Color(value);
    const shaded = new THREE.Color();
    return parts
      .flatMap((part) => part[name] ?? [])
      .map((geometry) => {
        const mergeable = toMergeable(geometry);
        const { count } = mergeable.attributes.position;
        ranges.push({ name, start, count, colour: value });
        start += count;
        const values = new Float32Array(count * 3);
        const { shade } = mergeable.attributes;
        for (let i = 0; i < count; i++) {
          shaded.copy(colour).multiplyScalar(shade ? shade.getX(i) : 1);
          shaded.toArray(values, i * 3);
        }
        mergeable.deleteAttribute('shade');
        if (isMixed) setFinish(mergeable, name, roughness);
        return mergeable.setAttribute('color', new THREE.BufferAttribute(values, 3));
      });
  });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  if (isMixed) useFinishes(material);
  const merged = mergeGeometries(fillInAttributes(geometries));
  merged.userData.ranges = ranges;
  const group = new THREE.Group();
  group.add(new THREE.Mesh(merged, material));
  return group;
}

const AREA_SIZE = 100;

// Splits things into stretches of street, so stretches out of view are not drawn.
export function groupByArea(placements, areaSize = AREA_SIZE) {
  const areas = new Map();
  for (const placement of placements) {
    const column = Math.floor(placement.x / areaSize);
    const row = Math.floor(placement.z / areaSize);
    const area = `${column},${row}`;
    if (!areas.has(area)) areas.set(area, []);
    areas.get(area).push(placement);
  }
  return [...areas.values()];
}

const transform = new THREE.Object3D();
transform.rotation.order = 'YXZ';

// Position, turn, tilt and size of one copy, where `pitch` lifts its front. Something that has fallen over can give a
// `rotation` quaternion instead of its yaw, and still has its own `roll` on top of that. The
// result is reused by the next call.
export function getPlacementMatrix({
  x,
  y = 0,
  z,
  yaw = 0,
  pitch = 0,
  roll = 0,
  scale = 1,
  rotation = null
}) {
  transform.position.set(x, y, z);
  if (rotation) transform.quaternion.copy(rotation);
  else transform.rotation.set(0, yaw, 0);
  transform.rotateX(pitch);
  transform.rotateZ(roll);
  transform.scale.setScalar(scale);
  transform.updateMatrix();
  return transform.matrix;
}

// One instanced copy of a mesh for all placements.
function createInstancedMesh({ geometry, material }, placements) {
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
  placements.forEach((placement, i) =>
    mesh.setMatrixAt(i, getPlacementMatrix(placement))
  );
  return mesh;
}

// Draws every mesh in `group` once per placement of { x, y, z, yaw, roll, scale }.
// Split by area so parts of the street that are out of view cost nothing.
export function createInstances(group, placements) {
  const instances = new THREE.Group();
  for (const areaPlacements of groupByArea(placements)) {
    for (const mesh of group.children) {
      instances.add(createInstancedMesh(mesh, areaPlacements));
    }
  }
  return instances;
}
