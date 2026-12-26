import * as THREE from 'three';
import { RICKSHAW } from '../../shared/config.js';
import { arch, box, loft, mergeParts } from '../geometry.js';

const TYRE_THICKNESS = 0.05;
const BOLT_COUNT = 4;
const MUDGUARD_SEGMENTS = 10;

export function createWheel(materials) {
  const tyre = new THREE.TorusGeometry(
    RICKSHAW.wheelRadius - TYRE_THICKNESS,
    TYRE_THICKNESS,
    8,
    22
  )
    .rotateY(Math.PI / 2)
    .scale(1.2, 1, 1);
  const rim = new THREE.CylinderGeometry(0.13, 0.13, 0.07, 18).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.045, 0.045, 0.1, 10).rotateZ(Math.PI / 2);
  const bolts = Array.from({ length: BOLT_COUNT }, (_, i) => {
    const angle = (i / BOLT_COUNT) * Math.PI * 2;
    return box(0.085, 0.03, 0.03, 0, Math.sin(angle) * 0.085, Math.cos(angle) * 0.085);
  });
  return mergeParts(materials, [{ trim: [tyre, hub, ...bolts], chrome: [rim] }]);
}

// Curved strip over the front wheel, centred on the wheel's axle.
export function createMudguard(materials) {
  const profile = arch(0.7, 8);
  const rows = Array.from({ length: MUDGUARD_SEGMENTS + 1 }, (_, i) => {
    const angle = 0.25 + (i / MUDGUARD_SEGMENTS) * (Math.PI - 0.6);
    return profile.map(([across, out]) => {
      const radius = RICKSHAW.wheelRadius + 0.015 + out * 0.03;
      return [across * 0.085, Math.sin(angle) * radius, -Math.cos(angle) * radius];
    });
  });
  return new THREE.Mesh(loft(rows), materials.paint);
}
