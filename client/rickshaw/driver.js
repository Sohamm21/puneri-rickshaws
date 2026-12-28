import * as THREE from 'three';
import { dressMaterial } from '../world/street/clothShader.js';
import { PERSON_COLOURS } from '../world/street/personMesh.js';
import { createSeatedPose, getPointInHand, poseArm } from '../world/street/personPose.js';
import { getHornTouch, HANDLEBAR } from './handlebar.js';
import { createSeatedBones, createSeatedGeometry, moveArm } from './seatedSkin.js';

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

// His whole body, sitting with both hands on the handlebar. Its left thumb can reach the horn button.
function createBodyGeometry(pose, detail) {
  const fromGrip = getHornTouch().setX(getHornTouch().x + HANDLEBAR.hand);
  const thumbTip = getPointInHand(-1, fromGrip.divideScalar(SIZE)).toArray();
  return createSeatedGeometry({ kind: DRIVER, colours: COLOURS, pose, detail, thumbTip });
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
  const { bones, arms } = createSeatedBones(pose, hip);
  const restNeck = pose.neck.clone().sub(hip);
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

  // Where his hands are, in his own size. The bar turns about its middle.
  const hold = { across: SEAT.hand[0], up: SEAT.hand[1], back: SEAT.hand[2], turn: 0 };

  // Keeps a hand on the handlebar while the shoulder moves.
  function reach(arm, lean) {
    const { side, rest, shoulder } = arm;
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
    moveArm(bones, arm, now);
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
