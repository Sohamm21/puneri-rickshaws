import * as THREE from 'three';
import { smoothingFactor } from '../../shared/math.js';
import { applyFall } from '../world/street/people.js';
import { blendPoses, placePose, scalePose } from './riderPoses.js';

const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
// How quickly a tumbling body goes from sitting to limp.
const LIMP_SPEED = 7;

// Somebody who was thrown, on their way from `sitting` to `limp`, in the world. `person` is one of
// thrownRiders.js, and `size` their { height, build }.
export function getTumblingPose({ x, z, fall, ground }, { sitting, limp, size }) {
  const position = new THREE.Vector3(x, ground.height, z);
  const rotation = new THREE.Quaternion().setFromAxisAngle(UP, fall.yaw);
  applyFall(fall, size, ground.slope, position, rotation);
  const share = smoothingFactor(LIMP_SPEED, fall.time);
  const pose = blendPoses(sitting, scalePose(limp, size.height), share);
  return placePose(pose, new THREE.Matrix4().compose(position, rotation, ONE));
}
