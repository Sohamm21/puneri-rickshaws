import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { easeBetween } from '../../../shared/math.js';
import { createClothMaterial, finishCloth, getRowsDistance, getSleeve } from './cloth.js';
import { bump, carve, cut, join, limb, noise, oval } from './field.js';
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

// The autowala in his khaki shirt, sculpted as he sits, for a camera that sees his arm and shoulder from close by.

const SKIN = 0x6f4a35;
const FACE = {
  skin: SKIN,
  lips: 0x5f3d32,
  brows: 0x120e0c,
  age: 0.15,
  jaw: 1.02,
  cheeks: 1,
  nose: 1.06,
  neck: 1.06,
  eyeOpen: 0.8,
  browUp: -0.001,
  browWidth: 1.3,
  mouth: 0,
  gaze: [0, 0],
  stubble: 0.5
};
const HAIR = {
  dark: 0x12100e,
  grey: 0x4a4541,
  scalp: 0x4a3428,
  greyness: 0.2,
  thickness: 0.011,
  parting: 0,
  softness: 0.018,
  bun: null,
  line: [
    [0, 0.07],
    [28, 0.074],
    [44, 0.064],
    [58, 0.036],
    [70, 0.002],
    [80, -0.012],
    [92, 0.012],
    [106, 0.008],
    [125, -0.035],
    [150, -0.07],
    [180, -0.078]
  ]
};
const EYES = [0, 1.478, -0.02];
const HIP = [0, 0.83, 0];
const NECK = [0, 1.335, 0.012];
const JOINTS = {
  shoulder: [0.172, 1.265, 0.012],
  elbow: [0.351, 1.027, -0.021],
  wrist: [0.42, 0.846, -0.193],
  hip: [0.085, 0.83, 0],
  knee: [0.13, 0.88, -0.38],
  ankle: [0.17, 0.515, -0.26]
};
const [SHIRT, TROUSERS] = [0x8a7550, 0x3d362b].map((hex) => new THREE.Color(hex));
const ROWS = [
  [0.74, 0.176, 0.13, 0.13],
  [0.82, 0.178, 0.142, 0.128],
  [0.9, 0.17, 0.142, 0.116],
  [1, 0.164, 0.128, 0.112],
  [1.1, 0.17, 0.122, 0.116],
  [1.19, 0.172, 0.116, 0.118],
  [1.255, 0.162, 0.094, 0.114],
  [1.295, 0.142, 0.076, 0.108],
  [1.33, 0.1, 0.064, 0.094]
];

// The collar lies round the neck and is open in front.
function addCollar(d, x, y, f) {
  const away = Math.hypot(x, (f + 0.018) * 1.02);
  const slope = y - 1.325 + 0.25 * (f + 0.02);
  const leaf = Math.max(
    Math.abs(away - 0.0665 - 0.35 * Math.max(0, 0.012 - slope)) - 0.0028,
    slope - 0.022,
    -0.022 - slope
  );
  const open = 0.3 - Math.abs(Math.atan2(x, f + 0.018));
  return Math.min(d, Math.max(leaf, open * 0.06) * 0.8);
}

function createShirtField() {
  const arms = SIDES.map((side) => ({ side, ...mirrorJoints(JOINTS, side) }));
  return (x, y, z) => {
    const f = -z;
    let d = getRowsDistance(x, y, f, ROWS);
    d = cut(d, getOpening(x, y, f), 0.004);
    for (const arm of arms)
      if (x * arm.side > 0.05)
        d = join(
          d,
          getSleeve(x, y, z, arm, { share: 0.72, loose: 0.018, side: arm.side }),
          0.03
        );
    d = addCollar(d, x, y, f);
    // A strip of buttons, and folds where he bends.
    if (f > 0) d -= 0.0016 * easeBetween(0.0175, 0.016, Math.abs(x));
    d +=
      0.004 * noise(x * 9, y * 30 + Math.abs(x) * 14, z * 9) * easeBetween(1.2, 0.85, y);
    d += 0.0018 * noise(x * 26, y * 34 + Math.abs(x) * 30, z * 26);
    return d * 0.8;
  };
}

// Where the shirt is open for the neck, above zero outside of it.
const getOpening = (x, y, f) =>
  Math.hypot(x, f + 0.018) * 0.9 -
  0.062 -
  0.4 * Math.max(0, y - 1.32) +
  (y < 1.24 ? 1 : 0);

function paintShirt(x, y, z, open) {
  const tone = SHIRT.clone();
  if (z < 0) tone.multiplyScalar(1 - 0.25 * bump(Math.abs(x) - 0.0165, 0.0009));
  return finishCloth(tone, x, y, z, open);
}

function getTrousers(x, y, z) {
  const side = Math.abs(x);
  const { hip, knee, ankle } = JOINTS;
  let d = oval(x, y - 0.8, z - 0.005, 0.172, 0.085, 0.13);
  let leg = limb(side, y, z, hip, knee, 0.082, 0.06);
  leg = join(leg, limb(side, y, z, knee, ankle, 0.058, 0.052), 0.02);
  d = join(d, leg, 0.03);
  return (d + 0.004 * noise(x * 18, y * 24, z * 18)) * 0.8;
}

const paintTrousers = (x, y, z, open) => finishCloth(TROUSERS.clone(), x, y, z, open);

// Builds him as a figure of figure.js. `eyes` is their height, for portrait.js.
export function createDriver() {
  const createSkin = (roughness) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  const skin = createSkin(0.66);
  const cloth = createClothMaterial();
  const head = createHead({ face: FACE, hair: HAIR });
  const onHead = (geometry) => geometry.translate(...EYES);
  const withNeck = () => ({ neck: 1 });
  const byLimbs = (weighLimb) => (x, y, z) => {
    const side = x < 0 ? -1 : 1;
    return weighLimb(x, y, z, mirrorJoints(JOINTS, side), side);
  };
  const byArms = byLimbs(weighArm);
  const parts = [
    {
      geometry: onHead(head.skin),
      material: skin,
      weigh: (x, y) => {
        const neck = easeBetween(1.28, 1.375, y);
        return { body: 1 - neck, neck };
      }
    },
    { geometry: onHead(head.hair), material: createSkin(0.55), weigh: withNeck },
    {
      geometry: onHead(mergeGeometries(head.eyes)),
      material: createSkin(0.2),
      weigh: withNeck
    },
    {
      geometry: carve(
        createShirtField(),
        { from: [-0.38, 0.73, -0.2], to: [0.38, 1.37, 0.17] },
        0.002,
        paintShirt
      ),
      material: cloth,
      weigh: byLimbs(weighSleeve)
    },
    {
      geometry: carve(
        getTrousers,
        { from: [-0.27, 0.43, -0.47], to: [0.27, 0.97, 0.16] },
        0.0035,
        paintTrousers
      ),
      material: cloth,
      weigh: byLimbs(weighLeg)
    },
    ...SIDES.map((side) => ({
      geometry: createArm(JOINTS, side, {
        // The hand that shows the price has its fingers apart, and the other one holds on.
        grasp: side < 0 ? { curl: 0.3, spread: 0.1 } : { curl: 2.2 },
        skin: SKIN,
        thickness: 1.02
      }),
      material: skin,
      weigh: byArms
    })),
    ...SIDES.map((side) => ({
      geometry: createFoot(side, JOINTS.ankle, { skin: SKIN, sandal: 0x2a1c14 }),
      material: skin,
      weigh: () => ({ [`Foot${side}`]: 1 })
    }))
  ];
  const figure = createFigure({ joints: JOINTS, neck: NECK, hip: HIP, parts });
  return { ...figure, eyes: EYES[1] };
}
