import * as THREE from 'three';
import { markWheel } from './rollingWheels.js';

const BOLTS = 6;

// Truck or bus wheel: a wide tyre, a steel dish with a ring of dark holes, and the arch above it.
export function createHeavyWheel({ radius, width, x, side, z }, isNear) {
  const sides = isNear ? 16 : 8;
  const cylinder = (size, thickness, across, count = sides) =>
    markWheel(
      new THREE.CylinderGeometry(size, size, thickness, count)
        .rotateZ(Math.PI / 2)
        .translate(across, radius, z),
      radius,
      z
    );
  const face = x + (side * width) / 2;
  const holes = Array.from({ length: isNear ? BOLTS : 0 }, (_, i) => {
    const angle = (i / BOLTS) * Math.PI * 2;
    return markWheel(
      new THREE.CircleGeometry(radius * 0.09, 6)
        .rotateY((side * Math.PI) / 2)
        .translate(
          face + side * 0.014,
          radius + Math.sin(angle) * radius * 0.38,
          z + Math.cos(angle) * radius * 0.38
        ),
      radius,
      z
    );
  });
  return {
    tyre: [cylinder(radius, width, x)],
    rim: [cylinder(radius * 0.6, 0.02, face, isNear ? 12 : 6)],
    dark: [
      ...holes,
      // The arch does not turn.
      new THREE.CylinderGeometry(radius * 1.2, radius * 1.2, 0.02, sides)
        .rotateZ(Math.PI / 2)
        .translate(face - side * 0.012, radius * 1.05, z)
    ]
  };
}
