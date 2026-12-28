import * as THREE from 'three';
import { createPersonParts } from '../world/street/personModel.js';
import { mergePerson } from '../world/street/personMesh.js';
import { getArmShares } from '../world/street/personPose.js';

// A person who sits at a handlebar as one skinned shape, for the drivers that players see up close.

const SIDES = { left: -1, right: 1 };
const BONES = [
  'seat',
  'waist',
  'neck',
  ...Object.keys(SIDES).flatMap((side) =>
    ['Upper', 'Forearm', 'Hand'].map((part) => side + part)
  )
];
const { smoothstep } = THREE.MathUtils;

// Which bones move a vertex of somebody standing, as { bone: share }.
function getShares(point, limb) {
  if (limb.w > 0) {
    const side = point.x < 0 ? 'left' : 'right';
    const { body, upper, forearm, hand } = getArmShares(point.y);
    return {
      waist: body,
      [`${side}Upper`]: upper,
      [`${side}Forearm`]: forearm,
      [`${side}Hand`]: hand
    };
  }
  if (limb.x !== 0) return { seat: 1 };
  const waist = smoothstep(point.y, 0.86, 1.1);
  const neck = smoothstep(point.y, 1.45, 1.54);
  return { seat: 1 - waist, waist: waist - neck, neck };
}

// Ties every vertex to the bones that move it, at most four each.
function addSkinning(geometry) {
  const { position, limb } = geometry.attributes;
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const point = new THREE.Vector3();
  const limbs = new THREE.Vector4();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    limbs.fromBufferAttribute(limb, i);
    Object.entries(getShares(point, limbs)).forEach(([bone, share], slot) => {
      indices[i * 4 + slot] = BONES.indexOf(bone);
      weights[i * 4 + slot] = share;
    });
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
}

// The body as one shape, standing.
function createStandingGeometry(kind, colours, detail) {
  const parts = createPersonParts(kind, detail);
  delete parts.phone;
  return mergePerson(parts, colours);
}

// How far every number of `to` is from the same one in `from`.
function subtract(to, from) {
  const values = to.array.map((value, i) => value - from.array[i]);
  return new THREE.BufferAttribute(values, from.itemSize);
}

// The whole body as one shape, bent by a `pose` of personPose.js. With a
// `thumbTip`, a place in the hand of somebody who stands, its one morph target stretches the left
// thumb to there.
export function createSeatedGeometry({ kind, colours, pose, detail, thumbTip }) {
  const geometry = createStandingGeometry(kind, colours, detail);
  addSkinning(geometry);
  geometry.setAttribute('rest', geometry.attributes.position.clone());
  pose.bend(geometry);
  if (!thumbTip) return geometry;

  const honking = pose.bend(
    createStandingGeometry({ ...kind, thumbTip }, colours, detail)
  );
  for (const name of ['position', 'normal']) {
    const change = subtract(honking.attributes[name], geometry.attributes[name]);
    geometry.morphAttributes[name] = [change];
  }
  geometry.morphTargetsRelative = true;
  return geometry;
}

// Bones for such a shape by name, in place for its `pose` with the waist at `hip`. Each of the `arms`
// has its `rest`, as from poseArm, and where its `shoulder` is from the hip.
export function createSeatedBones(pose, hip) {
  const bones = Object.fromEntries(BONES.map((name) => [name, new THREE.Bone()]));
  bones.waist.position.copy(hip);
  bones.neck.position.copy(pose.neck);
  const arms = Object.entries(SIDES).map(([name, side]) => {
    const rest = pose.arms[side];
    bones[`${name}Upper`].position.copy(rest.shoulder);
    bones[`${name}Forearm`].position.copy(rest.elbow);
    bones[`${name}Hand`].position.copy(rest.wrist);
    return { side, name, rest, shoulder: rest.shoulder.clone().sub(hip) };
  });
  return { bones, arms };
}

// Turns a bone from how it was on the seat to how it is in `now`.
function turnBone(bone, position, now, before) {
  bone.position.copy(position);
  bone.quaternion.copy(now.turn).multiply(before.turn.clone().invert());
}

// Moves the bones of one of the `arms` to a pose from poseArm.
export function moveArm(bones, { name, rest }, now) {
  turnBone(bones[`${name}Upper`], now.shoulder, now.upper, rest.upper);
  turnBone(bones[`${name}Forearm`], now.elbow, now.forearm, rest.forearm);
  turnBone(bones[`${name}Hand`], now.wrist, now.hand, rest.hand);
}
