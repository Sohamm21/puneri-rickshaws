import * as THREE from 'three';
import { box, limb, mergeParts, sphere } from './geometry.js';

const matte = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });

export function createDriver() {
  const khaki = [];
  const trousers = [];
  const skin = [];
  const dark = [];

  khaki.push(
    limb([0, 0.82, -0.18], [0, 1.1, -0.22], 0.15),
    limb([-0.14, 1.14, -0.22], [0.14, 1.14, -0.22], 0.075)
  );
  skin.push(
    limb([0, 1.2, -0.23], [0, 1.27, -0.24], 0.05),
    sphere(0.105, 0, 1.38, -0.25).scale(0.95, 1, 1),
    sphere(0.025, 0, 1.37, -0.36)
  );
  dark.push(
    new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)
      .rotateX(0.35)
      .translate(0, 1.4, -0.24),
    box(0.09, 0.02, 0.025, 0, 1.338, -0.35)
  );

  for (const side of [-1, 1]) {
    khaki.push(limb([side * 0.2, 1.13, -0.22], [side * 0.28, 0.96, -0.32], 0.05));
    skin.push(
      limb([side * 0.28, 0.96, -0.32], [side * 0.26, 1.0, -0.56], 0.036),
      sphere(0.045, side * 0.26, 1.01, -0.6)
    );
    trousers.push(
      limb([side * 0.09, 0.76, -0.2], [side * 0.17, 0.74, -0.52], 0.075),
      limb([side * 0.17, 0.74, -0.52], [side * 0.17, 0.46, -0.52], 0.055)
    );
    dark.push(box(0.09, 0.06, 0.22, side * 0.17, 0.4, -0.57));
  }

  return mergeParts([
    [matte(0xb08d57), khaki],
    [matte(0x5f4c30), trousers],
    [matte(0x8d5a3a), skin],
    [matte(0x17120f), dark]
  ]);
}
