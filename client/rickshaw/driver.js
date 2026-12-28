import * as THREE from 'three';
import { dressMaterial } from '../world/street/clothShader.js';
import { createPersonParts } from '../world/street/personModel.js';
import { mergePerson, PERSON_COLOURS } from '../world/street/personMesh.js';
import {
  createSeatedPose,
  getArmShares,
  getPointInHand,
  poseArm
} from '../world/street/personPose.js';
import { getHornTouch, HANDLEBAR } from './handlebar.js';

// A middle-aged autowala in khaki, as one of the PERSON_KINDS of personModel.js.
const DRIVER = {
  hair: 'short',
  trousers: 'charcoal',
  shoes: 'sandals',
  sleeveEnd: 1.16,
  hasCollar: true,
  hasPocket: true,
  hasMoustache: true,
  stubble: 0.7,
  isGripping: true
};
const COLOURS = {
  ...PERSON_COLOURS,
  skin: 0x7d5238,
  hair: 0x2b2725,
  dyed: 0x8a7550,
  charcoal: 0x4b4130
};
// A small man, compared with the 1.74 m of the model, or his head would be up in the hood.
const SIZE = 0.93;
const toOwnSize = (place) => place.map((metres) => metres / SIZE);
// How he sits, in the space of the rickshaw. See personPose.js.
const SEAT = {
  hip: { y: 0.735 / SIZE, z: -0.14 / SIZE },
  lean: 0.15,
  knee: toOwnSize([0.2, 0.75, -0.49]),
  foot: toOwnSize([0.17, 0.335, -0.4]),
  elbow: toOwnSize([0.42, 0.88, -0.2]),
  hand: toOwnSize([0.25, 1.0, -0.6])
};
const MOUTH = new THREE.Vector3(0, 1.557, -0.1);
// Behind his real eyes, so his hands and arms are in the picture.
const EYES = new THREE.Vector3(0, 1.635, 0.17);
const STANDING_NECK = new THREE.Vector3(0, 1.47, 0.01);
// How he leans all the way out of the right side: shifting along the seat in metres, and bending
// and turning in radians. The left hand slides along the handlebar, `leftHand` metres.
const LEAN_OUT = { slide: 0.2, waist: 0.9, neck: 0.15, turn: 1.25, leftHand: 0.27 };
const BONES = [
  'seat',
  'waist',
  'neck',
  ...['left', 'right'].flatMap((side) =>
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

// His body as one shape, standing.
function createStandingGeometry(kind, detail) {
  const parts = createPersonParts(kind, detail);
  delete parts.phone;
  return mergePerson(parts, COLOURS);
}

// How far every number of `to` is from the same one in `from`.
function subtract(to, from) {
  const values = to.array.map((value, i) => value - from.array[i]);
  return new THREE.BufferAttribute(values, from.itemSize);
}

// His whole body as one shape, sitting with both hands on the handlebar. Its one morph target
// stretches the left thumb to the horn button.
function createBodyGeometry(pose, detail) {
  const geometry = createStandingGeometry(DRIVER, detail);
  addSkinning(geometry);
  geometry.setAttribute('rest', geometry.attributes.position.clone());
  pose.bend(geometry);

  const fromGrip = getHornTouch().setX(getHornTouch().x + HANDLEBAR.hand);
  const thumbTip = getPointInHand(-1, fromGrip.divideScalar(SIZE)).toArray();
  const honking = pose.bend(createStandingGeometry({ ...DRIVER, thumbTip }, detail));
  for (const name of ['position', 'normal']) {
    const change = subtract(honking.attributes[name], geometry.attributes[name]);
    geometry.morphAttributes[name] = [change];
  }
  geometry.morphTargetsRelative = true;
  return geometry;
}

// The driver on his seat. `setLean` takes 0 for sitting up to 1 for his head out of the right
// side, as when he spits. `setHold` moves his hands to another handlebar, and
// `setThumb` takes 0 for his left thumb round the bar up to 1 for on the horn button.
// `setHeadVisible` hides his head from a camera inside it. `detail` is one of personModel.js.
export function createDriver(detail = 'close') {
  const pose = createSeatedPose(SEAT);
  const material = dressMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      side: THREE.DoubleSide
    }),
    { isDetailed: true, hasOwnLimbs: true }
  );
  const body = new THREE.SkinnedMesh(createBodyGeometry(pose, detail), material);
  // He is always next to the camera, and leaning would outgrow a fixed box.
  body.frustumCulled = false;
  const root = new THREE.Group().add(body);
  root.scale.setScalar(SIZE);

  const hip = new THREE.Vector3(0, SEAT.hip.y, SEAT.hip.z);
  const bones = Object.fromEntries(BONES.map((name) => [name, new THREE.Bone()]));
  const restNeck = pose.neck.clone().sub(hip);
  bones.waist.position.copy(hip);
  bones.neck.position.copy(pose.neck);
  const arms = [
    { side: -1, name: 'left' },
    { side: 1, name: 'right' }
  ].map(({ side, name }) => {
    const rest = pose.arms[side];
    bones[`${name}Upper`].position.copy(rest.shoulder);
    bones[`${name}Forearm`].position.copy(rest.elbow);
    bones[`${name}Hand`].position.copy(rest.wrist);
    return { side, name, rest, shoulder: rest.shoulder.clone().sub(hip) };
  });
  // All of them hang on the body itself, so each one can be placed on its own.
  body.add(...Object.values(bones));
  const mouth = new THREE.Object3D();
  mouth.position.copy(MOUTH).sub(STANDING_NECK);
  const eyes = new THREE.Object3D();
  eyes.position.copy(EYES).sub(STANDING_NECK);
  // Not on the neck itself, because that shrinks to nothing when the head is hidden.
  const face = new THREE.Object3D().add(mouth, eyes);
  body.add(face);
  root.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(Object.values(bones)));

  const elbowHint = new THREE.Vector3();
  const hand = new THREE.Vector3();

  // Turns a bone from how it was on the seat to how it is in `now`.
  function turnBone(bone, position, now, before) {
    bone.position.copy(position);
    bone.quaternion.copy(now.turn).multiply(before.turn.clone().invert());
  }

  // Where his hands are, in his own size. The bar turns about its middle.
  const hold = { across: SEAT.hand[0], up: SEAT.hand[1], back: SEAT.hand[2], turn: 0 };

  // Keeps a hand on the handlebar while the shoulder moves.
  function reach({ side, name, rest, shoulder }, lean) {
    const { waist } = bones;
    const moved = shoulder.clone().applyQuaternion(waist.quaternion).add(waist.position);
    const slide = side < 0 ? LEAN_OUT.leftHand * lean : 0;
    const across = side * hold.across + slide;
    hand.set(
      across * Math.cos(hold.turn),
      hold.up,
      hold.back - across * Math.sin(hold.turn)
    );
    elbowHint.set(side * SEAT.elbow[0], SEAT.elbow[1], SEAT.elbow[2]);
    elbowHint.sub(rest.shoulder).applyQuaternion(waist.quaternion).add(moved);
    const now = poseArm(side, moved, hand, elbowHint, hold.turn);
    turnBone(bones[`${name}Upper`], now.shoulder, now.upper, rest.upper);
    turnBone(bones[`${name}Forearm`], now.elbow, now.forearm, rest.forearm);
    turnBone(bones[`${name}Hand`], now.wrist, now.hand, rest.hand);
  }

  let shownLean = null;

  function setLean(lean) {
    if (lean === shownLean) return;
    shownLean = lean;
    const { seat, waist, neck } = bones;
    seat.position.x = LEAN_OUT.slide * lean;
    waist.position.x = LEAN_OUT.slide * lean;
    waist.rotation.z = -LEAN_OUT.waist * lean;
    neck.position.copy(restNeck).applyQuaternion(waist.quaternion).add(waist.position);
    const roll = -(LEAN_OUT.waist + LEAN_OUT.neck) * lean;
    neck.rotation.set(0, -LEAN_OUT.turn * lean, roll, 'ZYX');
    face.position.copy(neck.position);
    face.quaternion.copy(neck.quaternion);
    for (const arm of arms) reach(arm, lean);
  }

  // Puts both hands on a `bar` of { y, z, hand } in metres that is turned by `turn` radians, or
  // back on the one seen from outside if there is none.
  function setHold(bar, turn = 0) {
    const [across, up, back] = bar ? toOwnSize([bar.hand, bar.y, bar.z]) : SEAT.hand;
    if (up === hold.up && turn === hold.turn) return;
    Object.assign(hold, { across, up, back, turn });
    for (const arm of arms) reach(arm, shownLean);
  }

  function setThumb(share) {
    body.morphTargetInfluences[0] = share;
  }

  function setHeadVisible(isVisible) {
    bones.neck.scale.setScalar(isVisible ? 1 : 0.001);
  }

  setLean(0);
  return { root, mouth, eyes, setLean, setHold, setThumb, setHeadVisible };
}
