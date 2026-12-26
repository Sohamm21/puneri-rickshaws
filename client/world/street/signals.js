import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { box, createInstances, disc, mergeColoured } from '../../geometry.js';
import { pole } from './pole.js';

const ARM_LENGTH = 2.6;
const HEAD_Y = 5.4;

// Yellow signal post with one head over the road and one on the post. Lamps are not wired up yet.
function createSignal() {
  const colours = {
    yellow: 0xcf9a1c,
    black: 0x1a1b1c,
    unlit: 0x33302c,
    green: 0x2fbf6a
  };
  const heads = [
    { x: ARM_LENGTH, y: HEAD_Y },
    { x: 0, y: 2.9 }
  ];
  return mergeColoured(colours, [
    {
      yellow: [
        pole([0, 0, 0], [0, HEAD_Y + 0.5, 0], 0.09),
        pole([0, HEAD_Y + 0.3, 0], [ARM_LENGTH, HEAD_Y + 0.3, 0], 0.05)
      ]
    },
    ...heads.map(({ x, y }) => ({
      black: [box(0.34, 1, 0.24, x, y, 0.16)],
      unlit: [0.31, 0].map((height) => disc(0.11, 0.05, x, y + height, 0.3)),
      green: [disc(0.11, 0.05, x, y - 0.31, 0.3)]
    }))
  ]);
}

export function createSignals(signals) {
  // Each side needs its own model because the arm must reach over the road.
  const mirrored = createSignal();
  mirrored.children.forEach(({ geometry }) => mirrorAcross(geometry));
  const placeOn = (side) =>
    signals
      .filter((signal) => signal.side === side)
      .map(({ x, z, yaw }) => ({ x, z, yaw, y: STREET.footpathHeight }));
  const group = new THREE.Group();
  group.add(
    createInstances(createSignal(), placeOn('west')),
    createInstances(mirrored, placeOn('east'))
  );
  return group;
}

// Flips x. Swapping two corners of every triangle keeps the faces pointing outwards.
function mirrorAcross(geometry) {
  for (const name of ['position', 'normal']) {
    const attribute = geometry.attributes[name];
    const { array } = attribute;
    for (let i = 0; i < array.length; i += 3) array[i] = -array[i];
    for (let i = 0; i < array.length; i += 9) {
      const second = array.slice(i + 3, i + 6);
      array.copyWithin(i + 3, i + 6, i + 9);
      array.set(second, i + 6);
    }
  }
}
