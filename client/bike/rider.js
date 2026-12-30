import * as THREE from 'three';
import {
  createSeatedBones,
  createSeatedGeometry,
  moveArm
} from '../rickshaw/seatedSkin.js';
import { dressMaterial } from '../world/street/clothShader.js';
import { createSeatedPose, getPointInHand, poseArm } from '../world/street/personPose.js';
import { recolour } from '../recolour.js';
import { getRiderPaint } from './bikePaints.js';
import { getHornTouch } from './handlebar.js';
import { dressInPaint, HEADLESS_LOOK, RIDER_LOOK } from './looks.js';
import { GRIP, RIDER_PEG, STEERING } from './measures.js';
import { createLegs, tieLegs } from './riderLegs.js';
import { getSteeringTurn } from './steering.js';

// How he sits, as in personPose.js: knees at the tank and feet on the pegs.
export const SEAT = {
  hip: { y: 0.885, z: 0.2 },
  lean: 0.2,
  knee: [0.205, 0.755, -0.175],
  foot: [RIDER_PEG.x, RIDER_PEG.top, RIDER_PEG.z + 0.06],
  elbow: [0.42, 0.97, 0.02],
  hand: [GRIP.x, GRIP.y, GRIP.z]
};
// Where the camera is when looking through his eyes. It is behind the real ones, so that his arms and
// the handlebar are in the picture, and his body sinks back a little to stay out of it.
const EYES = [0, 1.58, 0.34];
// How far down he looks at the road, in radians.
export const RIDER_VIEW_PITCH = -0.36;
const SUNK = { y: -0.1, z: 0.09 };
// Share of a lean of the bike that his head does not go along with.
const HEAD_UPRIGHT = 0.55;
const PIVOT = new THREE.Vector3(0, STEERING.y, STEERING.z);

// Skin, cloth and helmet of a person who sits on the bike.
// `hasPattern` is that of clothShader.js.
export function createPersonMaterial({ hasPattern = false } = {}) {
  return dressMaterial(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      side: THREE.DoubleSide
    }),
    { isDetailed: true, hasOwnLimbs: true, hasPattern }
  );
}

// One skinned mesh of him, dressed as in looks.js.
function createBody(look, material, firstLegBone) {
  const geometry = tieLegs(createSeatedGeometry(look), firstLegBone, SEAT);
  const body = new THREE.SkinnedMesh(geometry, material);
  body.name = 'rider';
  body.castShadow = true;
  body.receiveShadow = true;
  // The camera is always close to him.
  body.frustumCulled = false;
  return body;
}

// The rider. `setSteer` moves his hands with a handlebar turned left by that many radians, `setLean`
// keeps his head upright while the bike leans to the right, `setThumb` takes 0 for his left thumb
// round the grip up to 1 for on the horn button, `getHolds` says where his hands are, and `setInside` prepares him for a camera at his
// `eyes`. `detail` is one of personModel.js.
export function createRider(detail) {
  const pose = createSeatedPose(SEAT);
  const material = createPersonMaterial();
  const isClose = detail === 'close';
  const hip = new THREE.Vector3(0, SEAT.hip.y, SEAT.hip.z);
  const { bones, arms } = createSeatedBones(pose, hip);
  const firstLegBone = Object.keys(bones).length;
  const legs = createLegs(SEAT);
  Object.assign(bones, legs.bones);
  const body = createBody(
    { ...RIDER_LOOK, pose, detail: isClose ? 'near' : detail },
    material,
    firstLegBone
  );
  // Finer hands, which only a camera at his eyes sees.
  const ownBody = isClose
    ? createBody(
        {
          ...HEADLESS_LOOK,
          pose,
          detail,
          thumbTip: getPointInHand(-1, getHornTouch()).toArray()
        },
        material,
        firstLegBone
      )
    : null;

  const eyes = new THREE.Object3D();
  eyes.position.set(...EYES);
  const root = new THREE.Group().add(body, eyes, ...Object.values(bones));
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(Object.values(bones));
  body.bind(skeleton);
  if (ownBody) {
    root.add(ownBody);
    ownBody.bind(skeleton);
    ownBody.visible = false;
  }

  let shownPaint = getRiderPaint('classic');
  let steer = null;
  // How far he has sunk and moved on the seat: for the view from his eyes, and to reach the road.
  const sunk = new THREE.Vector3();
  const slide = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const turnBack = new THREE.Quaternion();
  const toBar = (point) => point.sub(PIVOT).applyQuaternion(turnBack).add(PIVOT);
  const fromBar = (point) => point.clone().sub(PIVOT).applyQuaternion(turn).add(PIVOT);

  // Keeps a hand on its grip. The arm is posed as if the bar was straight, and turned with it.
  function reach(arm) {
    const { side, rest } = arm;
    const moved = bones.waist.position.clone().sub(hip);
    const now = poseArm(
      side,
      toBar(
        rest.shoulder
          .clone()
          .sub(hip)
          .applyQuaternion(bones.waist.quaternion)
          .add(bones.waist.position)
      ),
      new THREE.Vector3(side * GRIP.x, GRIP.y, GRIP.z),
      toBar(
        new THREE.Vector3(side * SEAT.elbow[0], SEAT.elbow[1], SEAT.elbow[2]).add(moved)
      ),
      -side * GRIP.sweep
    );
    const turned = ['shoulder', 'elbow', 'wrist'].map((name) => [
      name,
      fromBar(now[name])
    ]);
    const bent = ['upper', 'forearm', 'hand'].map((name) => [
      name,
      { turn: turn.clone().multiply(now[name].turn) }
    ]);
    moveArm(bones, arm, Object.fromEntries([...turned, ...bent]));
  }

  function setSteer(angle) {
    if (angle === steer) return;
    steer = angle;
    turn.copy(getSteeringTurn(angle));
    turnBack.copy(turn).invert();
    arms.forEach(reach);
  }

  function setLean(lean) {
    bones.neck.rotation.z = lean * HEAD_UPRIGHT;
  }

  // Where his wrists are and how his hands are turned on the grips, by side, as { at, turn }. That is as
  // seen from the bike, or in the world with the `matrix` of `root`.
  function getHolds(matrix = null) {
    const turned = new THREE.Quaternion();
    if (matrix) turned.setFromRotationMatrix(matrix);
    return Object.fromEntries(
      arms.map(({ side, name, rest }) => {
        const { position, quaternion } = bones[`${name}Hand`];
        const at = position.clone();
        if (matrix) at.applyMatrix4(matrix);
        return [
          side,
          { at, turn: turned.clone().multiply(quaternion).multiply(rest.hand.turn) }
        ];
      })
    );
  }

  // Moves his back over to the right and forwards, in radians, with his hands still on the grips.
  function setShift({ across, ahead }) {
    const { waist, neck } = bones;
    if (body.visible) waist.rotation.set(-ahead, 0, -across);
    else waist.rotation.set(0, 0, 0);
    waist.position.copy(hip).add(sunk).add(slide);
    neck.position
      .copy(pose.neck)
      .sub(hip)
      .applyQuaternion(waist.quaternion)
      .add(waist.position);
    arms.forEach(reach);
  }

  function setThumb(share) {
    ownBody.morphTargetInfluences[0] = share;
  }

  function setInside(isInside) {
    sunk.set(0, isInside ? SUNK.y : 0, isInside ? SUNK.z : 0);
    body.visible = !isInside;
    ownBody.visible = isInside;
    setShift({ across: 0, ahead: 0 });
  }

  // Puts his feet where those of feet.js are, or on the pegs with null. Call it once the bike is in its
  // place. `getGroundHeight` is how high the road is at x, z.
  function setFeet(feet, getGroundHeight) {
    root.updateWorldMatrix(true, false);
    slide.copy(legs.setFeet(feet, root.matrixWorld, getGroundHeight));
    bones.seat.position.copy(slide);
  }

  // Another helmet and collar, with the colours of getRiderPaint.
  function setPaint(paint) {
    shownPaint = paint;
    for (const { geometry } of [body, ownBody].filter(Boolean))
      recolour(geometry, dressInPaint(paint));
  }

  setPaint(shownPaint);
  setSteer(0);
  setFeet(null);
  return {
    root,
    body,
    ownBody,
    eyes,
    setPaint,
    // For the body that takes over from him when he falls.
    getPaint: () => shownPaint,
    setSteer,
    setLean,
    setShift,
    setThumb,
    setInside,
    setFeet,
    // His feet as in a pose of riderPoses.js, `back` metres further back.
    getFeet: legs.getPose,
    getHolds
  };
}
