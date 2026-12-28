import * as THREE from 'three';
import { clamp } from '../../../shared/math.js';
import { blendPoses, createPose, placePose, scalePose } from '../../bike/riderPoses.js';
import { SIDES } from '../../bike/riderBody.js';
import { JOINTS } from '../street/bodyShape.js';

// What the movements of getting on and off have in common, for any vehicle. The poses are those of
// riderPoses.js, seen from the vehicle.

const UP = new THREE.Vector3(0, 1, 0);
export const ANKLE = JOINTS.ankle.y;

// Standing as walkCycle.js lets people stand, so that somebody of the crowd can take over.
const STANDING = {
  hip: [0, JOINTS.hip.y, 0],
  pitch: 0,
  hands: SIDES.map((side) => [side * JOINTS.wrist.x, JOINTS.wrist.y, JOINTS.wrist.z]),
  feet: SIDES.map((side) => [side * JOINTS.ankle.x, ANKLE, JOINTS.ankle.z])
};

// Standing at { right, back } of a vehicle on ground of the height `ground`, turned by `facing` to the
// left of where it points, for somebody who is `height` times as tall.
export function createStandingPose({ right, back }, facing, ground, height) {
  const place = new THREE.Matrix4()
    .makeRotationY(facing)
    .setPosition(right, ground, back);
  return placePose(scalePose(createPose(STANDING), height), place);
}

// A pose from the numbers of createPose with all places seen from the vehicle, for somebody who is
// turned by `facing` to its left.
export function createTurnedPose({ facing = 0, ...numbers }) {
  const turnBack = (place) =>
    new THREE.Vector3(...place).applyAxisAngle(UP, -facing).toArray();
  const { hip, hands, feet, elbows = null, knees = null } = numbers;
  const local = createPose({
    ...numbers,
    hip: turnBack(hip),
    hands: hands.map(turnBack),
    feet: feet.map(turnBack),
    elbows: elbows?.map(turnBack),
    knees: knees?.map(turnBack)
  });
  return placePose(local, new THREE.Matrix4().makeRotationY(facing));
}

// Standing at the origin with one hand stretched out to the traffic, as somebody at the kerb does.
// `hand` is that of walkCycle.js: up to 1 for the right arm, down to -1 for the left one.
export function createWavingPose(hand, height) {
  const pose = createPose({ ...STANDING, headTurn: -0.7 * hand });
  const side = Math.sign(hand);
  if (side !== 0) {
    pose.hands[side] = {
      end: new THREE.Vector3(side * 0.67, 1.26, -0.21),
      hint: new THREE.Vector3(side * 0.45, 1, -0.05),
      turn: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, side * 0.4, side * 2.7, 'YXZ')
      ),
      hold: 1
    };
  }
  return scalePose(pose, height);
}

// How fast a number changes at a key between two others. It never swings past a key, so that a foot
// that is put down stays there.
function getSlope(before, after) {
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
}

// One number on a smooth curve through `values` at the times `at`, from key `i` to the next one.
function readCurve(at, values, i, part) {
  const speedAfter = (k) => (values[k + 1] - values[k]) / (at[k + 1] - at[k]);
  const slopeAt = (k) =>
    k === 0 || k === values.length - 1 ? 0 : getSlope(speedAfter(k - 1), speedAfter(k));
  const length = at[i + 1] - at[i];
  const rest = 1 - part;
  return (
    values[i] * (1 + 2 * part) * rest ** 2 +
    values[i + 1] * (3 - 2 * part) * part ** 2 +
    slopeAt(i) * length * part * rest ** 2 -
    slopeAt(i + 1) * length * part ** 2 * rest
  );
}

// The pose at `share`, from 0 to 1, of a list of { at, pose }, moving on through every one of them.
export function readMovement(keys, share) {
  const at = keys.map((key) => key.at);
  const next = at.findIndex((time) => time > share);
  const i = next < 0 ? keys.length - 2 : next - 1;
  const part = clamp((share - at[i]) / (at[i + 1] - at[i]), 0, 1);
  const smooth = (getPoint) =>
    new THREE.Vector3(
      ...['x', 'y', 'z'].map((axis) =>
        readCurve(
          at,
          keys.map(({ pose }) => getPoint(pose)[axis]),
          i,
          part
        )
      )
    );
  const pose = blendPoses(keys[i].pose, keys[i + 1].pose, part);
  const moveLimbs = (name) =>
    Object.fromEntries(
      SIDES.map((side) => [
        side,
        {
          ...pose[name][side],
          end: smooth((key) => key[name][side].end),
          hint: smooth((key) => key[name][side].hint)
        }
      ])
    );
  return {
    ...pose,
    hip: smooth(({ hip }) => hip),
    hands: moveLimbs('hands'),
    feet: moveLimbs('feet')
  };
}

// The same movement the other way round.
export const reverseMovement = (keys) =>
  keys.map(({ at, pose }) => ({ at: 1 - at, pose })).reverse();
