import * as THREE from 'three';

// Cloth cap with a peak, worn over short hair by somebody who stands.
export function addCap({ add, rounded }) {
  add(
    'cap',
    rounded(
      [
        [0, 1.672, 0.008, 0.088, 0.113],
        [0, 1.705, 0.01, 0.088, 0.113],
        [0, 1.742, 0.012, 0.068, 0.088],
        [0, 1.764, 0.012, 0.03, 0.04],
        [0, 1.768, 0.012, 0.003, 0.004]
      ],
      14
    )
  );
  add(
    'cap',
    new THREE.SphereGeometry(1, 10, 4)
      .scale(0.074, 0.008, 0.085)
      .rotateX(-0.16)
      .translate(0, 1.678, -0.115)
  );
}
