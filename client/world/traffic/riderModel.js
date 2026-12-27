import * as THREE from 'three';
import { createPersonParts } from '../street/personModel.js';
import { PERSON_COLOURS } from '../street/personMesh.js';
import { createSeatedPose } from '../street/personPose.js';
import { addHead } from '../street/personHead.js';
import { addHelmet, addScarf, DARK } from './headwear.js';

// Shirts of riders end above the elbow, at this height of somebody who stands.
const SLEEVE_END = 1.17;
// How the driver and the person behind sit, as in personPose.js.
const POSES = {
  driver: createSeatedPose({
    hip: { y: 0.85, z: 0.25 },
    lean: 0.16,
    knee: [0.16, 0.8, -0.16],
    foot: [0.11, 0.33, -0.08],
    elbow: [0.4, 0.95, 0.05],
    hand: [0.29, 1.045, -0.4]
  }),
  pillion: createSeatedPose({
    hip: { y: 0.9, z: 0.6 },
    lean: 0.06,
    knee: [0.25, 0.79, 0.21],
    foot: [0.23, 0.33, 0.3],
    elbow: [0.4, 1.0, 0.65],
    hand: [0.19, 1.0, 0.24]
  })
};

// A rider as one of the PERSON_KINDS of personModel.js, who can also stand or fall. `wearing` is
// 'helmet', 'scarf' or 'nothing' on their head, and `cloth` is the colour of the helmet or scarf.
export function describeRider({ trousers, wearing, cloth, isWoman }) {
  const kind = {
    isRider: true,
    isWoman,
    hair: isWoman ? 'long' : 'short',
    trousers,
    shoes: 'shoes',
    sleeveEnd: SLEEVE_END,
    hasCollar: !isWoman
  };
  if (wearing === 'nothing') return kind;
  return {
    ...kind,
    colours: { [DARK]: DARK, [cloth]: cloth },
    addHeadwear(shape) {
      const { add, rounded, isDetailed } = shape;
      if (wearing === 'scarf') {
        addScarf(add, cloth, rounded);
        return;
      }
      addHead(shape);
      addHelmet(add, cloth, isDetailed);
    }
  };
}

// Vehicles are painted in plain colours that can only be darker or lighter from point to point.
function simplifyTint(geometry) {
  const { tint } = geometry.attributes;
  if (!tint) return;
  const shades = new Float32Array(tint.count);
  for (let i = 0; i < tint.count; i++) {
    shades[i] = tint.getX(i) * 0.3 + tint.getY(i) * 0.6 + tint.getZ(i) * 0.1;
  }
  geometry.setAttribute('shade', new THREE.BufferAttribute(shades, 1));
  geometry.deleteAttribute('tint');
}

// Someone sitting on a scooter, as geometries listed by colour number. `look` is one of the riders
// of scooterLooks.js.
function createRider(look, pose, isNear) {
  const kind = { ...describeRider(look), isGripping: true };
  const parts = createPersonParts(kind, isNear ? 'near' : 'far');
  delete parts.phone;
  const colours = { ...PERSON_COLOURS, ...kind.colours, dyed: look.shirt };
  const rider = {};
  for (const [name, geometries] of Object.entries(parts)) {
    for (const geometry of geometries) {
      pose.bend(geometry);
      simplifyTint(geometry);
      geometry.deleteAttribute('limb');
      geometry.deleteAttribute('surface');
      (rider[colours[name]] ??= []).push(geometry);
    }
  }
  return rider;
}

// One or two people on a scooter, the driver first.
export function createRiders(people, isNear) {
  return people.map((person, i) =>
    createRider(person, i === 0 ? POSES.driver : POSES.pillion, isNear)
  );
}
