import * as THREE from 'three';
import { box, limb } from '../../geometry.js';
import { addHead, HAIR } from '../street/personHead.js';
import { createRounded } from '../street/roundedShape.js';

const SIDES = [-1, 1];
const SKIN = 0x8f6244;
const DARK = 0x15171a;
// Colours of the parts that personHead.js makes.
const HEAD_COLOURS = {
  skin: SKIN,
  hair: 0x17120f,
  eyes: 0x120e0c,
  eyeWhites: 0xd9d2c6,
  lips: 0x7a3b33,
  white: 0xdedad0
};
const STANDING_HIP_Y = 0.9;
const LEAN = -0.1;
// Where the driver and the person behind sit, and what their limbs reach: [across, up, back].
const POSES = {
  driver: {
    hip: { y: 0.83, z: 0.27 },
    knee: [0.15, 0.77, -0.15],
    foot: [0.11, 0.37, -0.1],
    elbow: [0.29, 1.08, 0.02],
    hand: [0.3, 1.06, -0.38]
  },
  pillion: {
    hip: { y: 0.88, z: 0.62 },
    knee: [0.25, 0.77, 0.3],
    foot: [0.24, 0.36, 0.38],
    elbow: [0.27, 1.12, 0.5],
    hand: [0.17, 1.02, 0.28]
  }
};

// Open-face shell with a dark visor across the front.
function addHelmet(add, colour, isNear) {
  const [across, up] = isNear ? [12, 7] : [7, 4];
  const shell = (radius, ...range) =>
    new THREE.SphereGeometry(radius, across, up, ...range)
      .scale(1, 1.08, 1.14)
      .translate(0, 1.635, 0.006);
  add(colour, shell(0.125, 0, Math.PI * 2, 0, Math.PI * 0.66));
  add(DARK, shell(0.128, Math.PI * 1.17, Math.PI * 0.66, Math.PI * 0.36, Math.PI * 0.24));
}

// Scarf wrapped round the whole face with sunglasses on top, against Pune's dust and sun.
function addScarf(add, colour, rounded) {
  add(
    colour,
    rounded(
      [
        [0, 1.4, 0.01, 0.105, 0.095],
        [0, 1.47, 0.005, 0.075, 0.08],
        [0, 1.55, -0.002, 0.083, 0.102],
        [0, 1.65, 0.004, 0.088, 0.108],
        [0, 1.73, 0.01, 0.062, 0.08],
        [0, 1.76, 0.012, 0.012, 0.016]
      ],
      12
    )
  );
  for (const side of SIDES)
    add(DARK, box(0.056, 0.042, 0.02, side * 0.034, 1.62, -0.104));
  // Knotted at the back of the neck, with the ends flapping behind.
  const knot = [0, 1.53, 0.095];
  add(colour, limb(knot, [0.045, 1.44, 0.2], 0.018, { capSegments: 1, sides: 4 }));
  add(colour, limb(knot, [-0.03, 1.4, 0.17], 0.018, { capSegments: 1, sides: 4 }));
}

// Someone sitting on a scooter, as geometries listed by colour. `wearing` is 'helmet', 'scarf'
// or 'nothing' on their head, and `cloth` is the colour of the helmet or scarf.
function createPerson({ shirt, trousers, wearing, cloth }, poseName, isNear) {
  const pose = POSES[poseName];
  const parts = {};
  const add = (colour, geometry) => {
    (parts[colour] ??= []).push(geometry);
  };
  const rounded = createRounded(isNear ? 1 : 0.5);
  // Bodies are shaped as if standing, then lowered onto the seat.
  const seat = (geometry) =>
    geometry
      .translate(0, -STANDING_HIP_Y, 0)
      .rotateX(LEAN)
      .translate(0, pose.hip.y, pose.hip.z);
  const addUpper = (colour, geometry) => add(colour, seat(geometry));

  addUpper(
    shirt,
    rounded(
      [
        [0, 0.88, 0.02, 0.165, 0.15],
        [0, 1.02, 0.01, 0.155, 0.125],
        [0, 1.17, 0, 0.16, 0.118],
        [0, 1.3, -0.002, 0.182, 0.118],
        [0, 1.39, 0.002, 0.172, 0.095],
        [0, 1.45, 0.006, 0.08, 0.066]
      ],
      10,
      6
    )
  );
  if (wearing === 'scarf') {
    addScarf(addUpper, cloth, rounded);
  } else {
    const addNamed = (name, geometry) => addUpper(HEAD_COLOURS[name], geometry);
    const shape = { add: addNamed, rounded, isDetailed: isNear };
    addHead(shape);
    if (wearing === 'helmet') addHelmet(addUpper, cloth, isNear);
    else HAIR.short(shape);
  }

  const detail = isNear ? { capSegments: 2, sides: 7 } : { capSegments: 1, sides: 4 };
  for (const side of SIDES) {
    const at = ([across, up, back]) => [side * across, up, back];
    const shoulder = [side * 0.185, pose.hip.y + 0.475, pose.hip.z - 0.045];
    const hip = [side * 0.09, pose.hip.y + 0.045, pose.hip.z - 0.02];
    add(shirt, limb(shoulder, at(pose.elbow), 0.05, detail));
    add(SKIN, limb(at(pose.elbow), at(pose.hand), 0.036, detail));
    add(trousers, limb(hip, at(pose.knee), 0.078, detail));
    add(trousers, limb(at(pose.knee), at(pose.foot), 0.056, detail));
    const [across, up, back] = at(pose.foot);
    add(DARK, box(0.085, 0.07, 0.24, across, up - 0.03, back - 0.05));
  }
  return parts;
}

// One or two people on a scooter, the driver first.
export function createRiders(people, isNear) {
  return people.map((person, i) =>
    createPerson(person, i === 0 ? 'driver' : 'pillion', isNear)
  );
}
