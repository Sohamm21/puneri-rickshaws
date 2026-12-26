import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../shared/math.js';

const UP = new THREE.Vector3(0, 1, 0);

export function box(width, height, depth, x, y, z) {
  return new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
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

export function limb(from, to, radius) {
  const start = new THREE.Vector3(...from);
  const direction = new THREE.Vector3(...to).sub(start);
  const length = direction.length();
  const middle = start.addScaledVector(direction, 0.5);
  return new THREE.CapsuleGeometry(radius, length, 3, 8)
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

// Shape drawn in (z, y), extruded into a panel centred on x.
export function sidePanel(shape, thickness, x) {
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 12
  })
    .rotateY(-Math.PI / 2)
    .translate(x + thickness / 2, 0, 0);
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
