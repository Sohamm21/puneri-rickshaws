import * as THREE from 'three';
import { JOINTS } from '../world/street/bodyShape.js';
import { mergePerson } from '../world/street/personMesh.js';
import { createPersonParts } from '../world/street/personModel.js';
import { HANGS_LOOSE } from '../world/street/walkCycle.js';
import { getArmShares } from '../world/street/personPose.js';

// A whole person as one skinned shape that can take any pose, for the rider on his way back to the
// bike and for his passenger. His bones are placed in the world, each one at the joint above it.

export const SIDES = [-1, 1];
const LIMBS = ['Upper', 'Forearm', 'Hand', 'Thigh', 'Shin', 'Foot'];
const JOINT_OF = {
  Upper: 'shoulder',
  Forearm: 'elbow',
  Hand: 'wrist',
  Thigh: 'hip',
  Shin: 'knee',
  Foot: 'ankle'
};
const BONES = [
  'body',
  'neck',
  ...SIDES.flatMap((side) => LIMBS.map((limb) => limb + side))
];
const { smoothstep } = THREE.MathUtils;

const HIP = new THREE.Vector3(0, JOINTS.hip.y, 0);
const NECK = new THREE.Vector3(0, JOINTS.neck.y, JOINTS.neck.z);
// Where a joint of somebody who stands is on the left (-1) or right (1).
const getJoint = (name, side) =>
  new THREE.Vector3(side * JOINTS[name].x, JOINTS[name].y, JOINTS[name].z);

// Shares out a part of the cloth between both legs, if there is any.
function shareLegs(bone, share, right) {
  if (share === 0) return {};
  return { [`${bone}-1`]: share * (1 - right), [`${bone}1`]: share * right };
}

// Which bones move a vertex of somebody who stands, as { bone: share }.
function getShares({ x, y }, limb, isCloth) {
  const side = x < 0 ? -1 : 1;
  if (limb.w > 0) {
    const { body, upper, forearm, hand } = getArmShares(y);
    return {
      body,
      [`Upper${side}`]: upper,
      [`Forearm${side}`]: forearm,
      [`Hand${side}`]: hand
    };
  }
  if (limb.x !== 0) {
    const shin = 1 - smoothstep(y, JOINTS.knee.y - 0.07, JOINTS.knee.y + 0.07);
    const foot = 1 - smoothstep(y, 0.08, 0.14);
    return {
      [`Thigh${side}`]: 1 - shin,
      [`Shin${side}`]: shin - foot,
      [`Foot${side}`]: foot
    };
  }
  if (isCloth && limb.z !== HANGS_LOOSE && y < JOINTS.hip.y + 0.06) {
    // The hem of a shirt goes along with the thighs under it, and a saree with the whole legs.
    const onLegs = 1 - smoothstep(y, 0.8, 0.98);
    const onShins = 1 - smoothstep(y, JOINTS.knee.y - 0.09, JOINTS.knee.y + 0.09);
    const right = smoothstep(x, -0.07, 0.07);
    return {
      ...(onLegs < 1 && { body: 1 - onLegs }),
      ...shareLegs('Thigh', onLegs * (1 - onShins), right),
      ...shareLegs('Shin', onLegs * onShins, right)
    };
  }
  const neck = smoothstep(y, 1.45, 1.54);
  return { body: 1 - neck, neck };
}

// Ties every vertex to at most four bones.
function addSkinning(geometry) {
  const { position, limb, surface } = geometry.attributes;
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const point = new THREE.Vector3();
  const limbs = new THREE.Vector4();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    limbs.fromBufferAttribute(limb, i);
    const shares = getShares(point, limbs, surface.getY(i) !== 0);
    Object.entries(shares).forEach(([bone, share], slot) => {
      indices[i * 4 + slot] = BONES.indexOf(bone);
      weights[i * 4 + slot] = share;
    });
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  geometry.setAttribute('rest', position.clone());
  return geometry;
}

// Bends a limb of two bones from `root` towards `end`, with its middle joint on the side of `hint`.
// Returns both joints. An end out of reach is pulled in, so nothing stretches.
export function bendLimb(root, end, hint, upperLength, lowerLength) {
  const along = end.clone().sub(root);
  const reach = Math.min(along.length(), (upperLength + lowerLength) * 0.999);
  along.normalize();
  const share = (upperLength ** 2 - lowerLength ** 2 + reach ** 2) / (2 * reach);
  const bend = Math.sqrt(Math.max(0, upperLength ** 2 - share ** 2));
  const outward = hint.clone().sub(root);
  outward.addScaledVector(along, -outward.dot(along)).normalize();
  return {
    middle: root.clone().addScaledVector(along, share).addScaledVector(outward, bend),
    end: root.clone().addScaledVector(along, reach)
  };
}

// Somebody in their clothes. `setPose` takes a pose of riderPoses.js. `setSize` moves the joints of a
// shape that has been stretched to another { height, build }. `detail` is one of personModel.js.
export function createRiderBody({ kind, colours }, material, detail = 'near') {
  const parts = createPersonParts(kind, detail);
  delete parts.phone;
  const geometry = addSkinning(mergePerson(parts, colours));
  const bones = Object.fromEntries(BONES.map((name) => [name, new THREE.Bone()]));
  const hipJoint = HIP.clone();
  const neckJoint = NECK.clone();
  const joints = Object.fromEntries(
    SIDES.map((side) => [
      side,
      Object.fromEntries(
        Object.values(JOINT_OF).map((name) => [name, getJoint(name, side)])
      )
    ])
  );
  const getStart = (name) => {
    if (name === 'body') return hipJoint;
    if (name === 'neck') return neckJoint;
    const side = name.endsWith('-1') ? -1 : 1;
    return joints[side][JOINT_OF[name.replace(/-?1$/, '')]];
  };
  const inverses = BONES.map(() => new THREE.Matrix4());
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'returningRider';
  // His bones leave the place of the mesh.
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.add(...Object.values(bones));
  mesh.bind(new THREE.Skeleton(Object.values(bones), inverses), new THREE.Matrix4());

  function setSize({ height, build }) {
    const stretch = (joint, standing) =>
      joint.set(standing.x * build, standing.y * height, standing.z * build);
    stretch(hipJoint, HIP);
    stretch(neckJoint, NECK);
    for (const side of SIDES) {
      for (const [name, joint] of Object.entries(joints[side])) {
        stretch(joint, getJoint(name, side));
      }
    }
    for (const [i, name] of BONES.entries()) {
      inverses[i].makeTranslation(getStart(name).clone().negate());
    }
  }

  const back = new THREE.Quaternion();

  // Turns a bone from how it hangs on somebody who stands to between two joints, along with the body.
  function layBone(name, [standingStart, standingEnd], start, end, body) {
    const hanging = standingEnd.clone().sub(standingStart).normalize();
    const now = end.clone().sub(start).normalize().applyQuaternion(back);
    const bone = bones[name];
    bone.position.copy(start);
    bone.quaternion.setFromUnitVectors(hanging, now).premultiply(body);
    return bone;
  }

  // Where a joint is that is fixed to the body.
  const onBody = (pose, joint) =>
    joint.clone().sub(hipJoint).applyQuaternion(pose.body).add(pose.hip);

  function setLimb(pose, side, names, jointNames, { end, hint }) {
    const [root, middle, tip] = jointNames.map((name) => joints[side][name]);
    const start = onBody(pose, root);
    const bent = bendLimb(
      start,
      end,
      hint,
      root.distanceTo(middle),
      middle.distanceTo(tip)
    );
    layBone(names[0] + side, [root, middle], start, bent.middle, pose.body);
    const lower = layBone(
      names[1] + side,
      [middle, tip],
      bent.middle,
      bent.end,
      pose.body
    );
    const last = bones[names[2] + side];
    last.position.copy(bent.end);
    return { lower, last };
  }

  function setPose(pose) {
    back.copy(pose.body).invert();
    bones.body.position.copy(pose.hip);
    bones.body.quaternion.copy(pose.body);
    bones.neck.position.copy(onBody(pose, neckJoint));
    bones.neck.quaternion.copy(pose.head);
    for (const side of SIDES) {
      const hand = pose.hands[side];
      const arm = setLimb(
        pose,
        side,
        ['Upper', 'Forearm', 'Hand'],
        ['shoulder', 'elbow', 'wrist'],
        hand
      );
      arm.last.quaternion.slerpQuaternions(arm.lower.quaternion, hand.turn, hand.hold);
      const foot = pose.feet[side];
      const leg = setLimb(
        pose,
        side,
        ['Thigh', 'Shin', 'Foot'],
        ['hip', 'knee', 'ankle'],
        foot
      );
      leg.last.quaternion.copy(foot.turn);
    }
  }

  setSize({ height: 1, build: 1 });
  return { mesh, setSize, setPose };
}
