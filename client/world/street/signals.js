import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { box, createInstances, disc, mergeColoured, mergeParts } from '../../geometry.js';
import { pole } from './pole.js';

const ARM_LENGTH = 2.6;
const HEAD_Y = 5.4;

// One head over the road and one on the post.
const HEADS = [
  { x: ARM_LENGTH, y: HEAD_Y },
  { x: 0, y: 2.9 }
];
const LAMPS = {
  red: { height: 0.31, colour: 0xff3322 },
  amber: { height: 0, colour: 0xffb020 },
  green: { height: -0.31, colour: 0x36f08a }
};

// Yellow signal post with all its lamps off.
function createSignal() {
  const colours = {
    yellow: 0xcf9a1c,
    black: 0x1a1b1c,
    unlit: 0x33302c
  };
  return mergeColoured(colours, [
    {
      yellow: [
        pole([0, 0, 0], [0, HEAD_Y + 0.5, 0], 0.09),
        pole([0, HEAD_Y + 0.3, 0], [ARM_LENGTH, HEAD_Y + 0.3, 0], 0.05)
      ]
    },
    ...HEADS.map(({ x, y }) => ({
      black: [box(0.34, 1, 0.24, x, y, 0.16)],
      unlit: Object.values(LAMPS).map(({ height }) =>
        disc(0.11, 0.05, x, y + height, 0.3)
      )
    }))
  ]);
}

// Glowing lamp of one colour on both heads of a post.
function createLitLamp({ height, colour }, side) {
  const mirror = side === 'east' ? -1 : 1;
  const lamps = HEADS.map(({ x, y }) => disc(0.115, 0.05, x * mirror, y + height, 0.31));
  return mergeParts({ lit: new THREE.MeshBasicMaterial({ color: colour }) }, [
    { lit: lamps }
  ]);
}

// Signal posts on both sides of the road. `show` takes the colour of each set of signals, in
// order along the road.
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

  const distances = [...new Set(signals.map(({ distance }) => distance))];
  const lamps = signals.flatMap(({ side, distance, x, z, yaw }) =>
    Object.entries(LAMPS).map(([name, lamp]) => {
      const lit = createLitLamp(lamp, side);
      lit.position.set(x, STREET.footpathHeight, z);
      lit.rotation.y = yaw;
      group.add(lit);
      return { lit, name, index: distances.indexOf(distance) };
    })
  );

  function show(colours) {
    for (const { lit, name, index } of lamps) lit.visible = colours[index] === name;
  }

  show(distances.map(() => 'green'));
  return { group, show };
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
