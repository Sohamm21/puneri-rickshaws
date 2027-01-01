import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { easeBetween } from '../../../shared/math.js';
import { createClothMaterial, paintPlain } from './cloth.js';
import {
  createFigure,
  mirrorJoints,
  SIDES,
  weighArm,
  weighLeg,
  weighSleeve
} from './figure.js';
import { createArm } from './hand.js';
import { createFoot } from './foot.js';
import { createHead } from './head.js';
import { createSaree } from './saree.js';

// A kaku in her fifties for the haggling in front of Goodluck. The camera sees her back, her hands and her outline: her face
// is not made for being seen from close by.

const SKIN = 0x8d6c56;
const FACE = {
  skin: SKIN,
  lips: 0x7d5547,
  brows: 0x2a211d,
  age: 0,
  jaw: 0.9,
  cheeks: 1.12,
  nose: 0.92,
  neck: 0.92,
  eyeOpen: 0.75,
  browUp: 0.001,
  browWidth: 0.8,
  mouth: 0,
  gaze: [0, 0]
};
const HAIR = {
  dark: 0x1a1512,
  grey: 0x7d756d,
  scalp: 0x6d5444,
  greyness: 0.4,
  thickness: 0.0085,
  parting: 0.003,
  softness: 0.024,
  bun: { y: 0, back: 0.112 },
  line: [
    [0, 0.072],
    [25, 0.066],
    [45, 0.05],
    [62, 0.026],
    [76, 0.012],
    [92, 0.016],
    [106, 0.006],
    [125, -0.03],
    [150, -0.055],
    [180, -0.06]
  ]
};
// Where the middle between her eyes is.
const EYES = [0, 1.45, -0.02];
const HIP = [0, 0.83, 0];
const NECK = [0, 1.31, 0.012];
// From here on the end of the pallu hangs free.
const TAIL = [-0.1, 1.02, 0.11];
const JOINTS = {
  shoulder: [0.154, 1.25, 0.016],
  elbow: [0.314, 1.044, -0.012],
  wrist: [0.394, 0.868, -0.145],
  hip: [0.085, 0.83, 0],
  knee: [0.09, 0.455, 0],
  ankle: [0.09, 0.085, 0.01]
};
const [GOLD, GLASS] = [0xb98a3c, 0x1d5a3a];

// Four bangles round a wrist, two of green glass between two of gold.
function createBangles(side) {
  const { elbow, wrist } = mirrorJoints(JOINTS, side);
  const way = new THREE.Vector3(...wrist).sub(new THREE.Vector3(...elbow));
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    way.clone().normalize()
  );
  const rings = [GOLD, GLASS, GLASS, GOLD].map((hex, i) => {
    const at = new THREE.Vector3(...elbow).addScaledVector(way, 0.79 + i * 0.027);
    const ring = new THREE.TorusGeometry(0.0312, 0.0019, 10, 48)
      .rotateX(0.07 * (i - 1.4))
      .applyQuaternion(turn)
      // They lie on the arm instead of floating round it.
      .translate(at.x, at.y - 0.004, at.z);
    return paintPlain(ring, hex);
  });
  return mergeGeometries(rings);
}

const createSkin = (roughness, more) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...more });

// Which bones move a place on her: the neck, the sleeves, and the saree, which goes along with both legs.
const byNeck = (x, y) => {
  const neck = easeBetween(1.26, 1.35, y);
  return { body: 1 - neck, neck };
};
const byArms = (x, y, z) => {
  const side = x < 0 ? -1 : 1;
  return weighSleeve(x, y, z, mirrorJoints(JOINTS, side), side);
};
// The end of the pallu hangs free, and swings a little with each step.
const byStep = (x, y) => {
  const loose = easeBetween(TAIL[1], 0.62, y);
  return { body: 1 - loose, tail: loose };
};
function byLegs(x, y, z) {
  const right = easeBetween(-0.12, 0.12, x);
  const shares = { body: 0 };
  for (const side of SIDES) {
    const joints = mirrorJoints(JOINTS, side);
    const part = side > 0 ? right : 1 - right;
    const legs = weighLeg(joints.hip[0], y, z * 0.3, joints, side);
    for (const [bone, share] of Object.entries(legs))
      shares[bone] = (shares[bone] ?? 0) + share * part;
  }
  return shares;
}

// Builds her as a figure of figure.js. `eyes` is their height, for portrait.js.
export function createKaku() {
  const [skin, hair, metal] = [
    createSkin(0.68),
    createSkin(0.55),
    createSkin(0.35, { metalness: 0.7 })
  ];
  const cloth = createClothMaterial();
  const head = createHead({ face: FACE, hair: HAIR });
  const onHead = (geometry) => geometry.translate(...EYES);
  const withNeck = () => ({ neck: 1 });
  const saree = createSaree(JOINTS);
  const parts = [
    { geometry: onHead(head.skin), material: skin, weigh: byNeck },
    { geometry: onHead(head.hair), material: hair, weigh: withNeck },
    {
      geometry: onHead(mergeGeometries(head.eyes)),
      material: createSkin(0.2),
      weigh: withNeck
    },
    { geometry: saree.blouse, material: cloth, weigh: byArms },
    { geometry: saree.skirt, material: cloth, weigh: byLegs },
    { geometry: saree.back, material: cloth, weigh: byStep }
  ];
  for (const side of SIDES) {
    const weigh = (x, y, z) => weighArm(x, y, z, mirrorJoints(JOINTS, side), side);
    const grasp = side > 0 ? { curl: 0.55, spread: 0.06 } : { curl: 1 };
    parts.push(
      { geometry: createArm(JOINTS, side, { grasp, skin: SKIN }), material: skin, weigh },
      { geometry: createBangles(side), material: metal, weigh },
      {
        geometry: createFoot(side, JOINTS.ankle, { skin: SKIN, sandal: 0x3a2a20 }),
        material: skin,
        weigh: () => ({ [`Foot${side}`]: 1 })
      }
    );
  }
  const figure = createFigure({
    joints: JOINTS,
    neck: NECK,
    hip: HIP,
    tail: TAIL,
    parts
  });
  return { ...figure, eyes: EYES[1] };
}
