import * as THREE from 'three';
import { RICKSHAW } from '../../shared/config.js';
import { arch, box, limb, loft } from '../geometry.js';
import { mergePieces } from './pieces.js';

const THIN = { capSegments: 1, sides: 6 };
const SLOT_COUNT = 8;
const ARCH_SEGMENTS = 12;
const WHEEL_SEGMENTS = 20;
// Half of each outline as [distance from the axle, distance from the middle], in metres.
export const TYRE = [
  [0.138, 0.04],
  [0.17, 0.057],
  [0.212, 0.042],
  [RICKSHAW.wheelRadius, 0.018]
];
const RIM = [
  [0.142, 0.05],
  [0.118, 0.026],
  [0.05, 0.036],
  [0.042, 0.06],
  [0.001, 0.062]
];
const SPRING = { turns: 6, radius: 0.034, bottomY: 0.06, topY: 0.3, x: 0.095, z: -0.03 };

// Turns an outline round the axle, the same on both sides of the wheel.
function spin(half) {
  const otherHalf = half.map(([radius, across]) => [radius, -across]).reverse();
  const points = [...half, ...otherHalf].map((point) => new THREE.Vector2(...point));
  return new THREE.LatheGeometry(points, WHEEL_SEGMENTS).rotateZ(Math.PI / 2);
}

// Tyre on a pressed steel rim with a hub and a ring of slots.
export function createWheel(materials) {
  const slots = Array.from({ length: SLOT_COUNT }, (_, i) =>
    box(0.066, 0.026, 0.014, 0, 0, 0.098).rotateX((i / SLOT_COUNT) * Math.PI * 2)
  );
  return mergePieces(materials, [{ trim: [spin(TYRE), ...slots], chrome: [spin(RIM)] }]);
}

// Curved strip over a wheel, centred on its axle. The angles go from the front over the top.
export function createWheelArch({ radius, halfWidth, from, to }) {
  const profile = arch(0.7, 8);
  return loft(
    Array.from({ length: ARCH_SEGMENTS + 1 }, (_, i) => {
      const angle = from + (i / ARCH_SEGMENTS) * (to - from);
      return profile.map(([across, out]) => {
        const distance = radius + out * 0.035;
        return [
          across * halfWidth,
          Math.sin(angle) * distance,
          -Math.cos(angle) * distance
        ];
      });
    })
  );
}

// Coil around the damper beside the front wheel, as separate rings because nobody can tell.
function createSpring() {
  const { turns, radius, bottomY, topY, x, z } = SPRING;
  return Array.from({ length: turns }, (_, i) =>
    new THREE.TorusGeometry(radius, 0.008, 4, 10)
      .rotateX(Math.PI / 2 + 0.2)
      .translate(x, bottomY + ((i + 0.5) / turns) * (topY - bottomY), z)
  );
}

// Mudguard, fork, spring and damper, which steer with the front wheel.
export function createFrontFork(materials) {
  const { bottomY, topY, x, z } = SPRING;
  const mudguard = createWheelArch({
    radius: RICKSHAW.wheelRadius + 0.018,
    halfWidth: 0.1,
    from: 0.2,
    to: Math.PI - 0.35
  });
  const fork = [
    limb([-0.085, 0, 0], [-0.085, 0.3, 0.05], 0.018, THIN),
    limb([-0.085, 0, 0], [0.085, 0, 0], 0.014, THIN),
    limb([x, 0, 0], [x, bottomY, z], 0.02, THIN),
    limb([x, bottomY, z], [x, topY, z], 0.016, THIN)
  ];
  return mergePieces(materials, [{ paint: [mudguard, ...createSpring(), ...fork] }]);
}
