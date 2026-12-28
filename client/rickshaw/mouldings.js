import * as THREE from 'three';
import { loft } from '../geometry.js';

// Small moulded parts for the cockpit. All sizes are in metres. They lie in the x-y plane and face
// +z until `placeParts` puts them somewhere.

// Closed outline of a rectangle at depth `z`, as [x, y, z] points. Its round corners have
// `cornerSteps` edges each.
function roundedRing(halfWidth, halfHeight, radius, z, [x, y], cornerSteps) {
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1]
  ];
  const points = corners.flatMap(([right, up], corner) =>
    Array.from({ length: cornerSteps + 1 }, (_, i) => {
      const angle = (corner + i / cornerSteps) * (Math.PI / 2);
      return [
        x + right * (halfWidth - radius) + radius * Math.cos(angle),
        y + up * (halfHeight - radius) + radius * Math.sin(angle),
        z
      ];
    })
  );
  return [...points, points[0]];
}

// Closes a shape with a flat face inside its last ring, which has a crisp edge.
function closeRing(ring) {
  const corners = ring.slice(0, -1);
  const middle = [0, 1, 2].map(
    (axis) => corners.reduce((sum, point) => sum + point[axis], 0) / corners.length
  );
  return [ring, ring.map(() => middle)];
}

// Plate or block from `back` to `front` with round corners and a bevelled face.
export function createPlate({
  halfWidth,
  halfHeight,
  radius = 0.006,
  back = -0.01,
  front = 0,
  bevel = 0.002,
  at = [0, 0],
  cornerSteps = 2
}) {
  const inner = roundedRing(
    halfWidth - bevel,
    halfHeight - bevel,
    Math.max(0.0005, radius - bevel),
    front,
    at,
    cornerSteps
  );
  return loft([
    roundedRing(halfWidth, halfHeight, radius, back, at, cornerSteps),
    roundedRing(halfWidth, halfHeight, radius, front - bevel, at, cornerSteps),
    inner,
    ...closeRing(inner)
  ]);
}

// Block that is hollow and open at its face, with walls `wall` thick.
export function createTray({ halfWidth, halfHeight, radius, back, front, wall, at }) {
  const steps = 2;
  const outer = (z) => roundedRing(halfWidth, halfHeight, radius, z, at, steps);
  const inner = (z) =>
    roundedRing(halfWidth - wall, halfHeight - wall, radius - wall / 2, z, at, steps);
  const floor = inner(back + 0.02);
  return loft([
    outer(back),
    outer(front),
    outer(front),
    inner(front),
    inner(front),
    floor,
    ...closeRing(floor)
  ]);
}

// Darkens a part from `bottom` to `top` along y, like the shade inside a hollow.
export function shadeUpwards(geometry, bottom, top) {
  const { position } = geometry.attributes;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const shades = Array.from({ length: position.count }, (_, i) =>
    THREE.MathUtils.mapLinear(position.getY(i), min.y, max.y, bottom, top)
  );
  return geometry.setAttribute('shade', new THREE.Float32BufferAttribute(shades, 1));
}

// Tips parts back by `tilt` radians and moves them to [x, y, z]. Takes { material: [geometry] }.
export function placeParts(parts, [x, y, z], tilt = 0) {
  for (const geometry of Object.values(parts).flat()) {
    geometry.rotateX(tilt).translate(x, y, z);
  }
  return parts;
}
