import * as THREE from 'three';
import { putOnLook } from '../../../client/bike/passengerLook.js';
import { createRiderBody } from '../../../client/bike/riderBody.js';
import { blendPoses, createPose } from '../../../client/bike/riderPoses.js';
import { createPersonMaterial } from '../../../client/bike/rider.js';
import {
  getPassengerLook,
  PASSENGER_LOOKS
} from '../../../client/world/passengers/looks.js';
import { PERSON_COLOURS } from '../../../client/world/street/personMesh.js';
import { easeBetween } from '../../../shared/math.js';

// The autowala of client/rickshaw/driver.js, but free to use his hands.
const DRIVER = {
  hair: 'short',
  trousers: 'charcoal',
  shoes: 'sandals',
  sleeveEnd: 1.16,
  hasCollar: true,
  hasPocket: true,
  hasMoustache: true,
  stubble: 0.7,
  colours: { skin: 0x7d5238, hair: 0x2b2725, dyed: 0x8a7550, charcoal: 0x4b4130 }
};
const DRIVER_SIZE = 0.93;
const UP = new THREE.Vector3(0, 1, 0);

// Somebody with a face and hands for a camera from close by, in one of the clothes of the game. `setPose` takes a pose
// of client/bike/riderPoses.js in the world.
function createPerson(kind, material) {
  const colours = { ...PERSON_COLOURS, ...kind.colours };
  const body = createRiderBody({ kind, colours }, material, 'close');
  Object.assign(body.mesh, { visible: true, castShadow: true, receiveShadow: true });
  return body;
}

// The driver of an auto.
export function createDriver() {
  const body = createPerson(DRIVER, createPersonMaterial());
  body.mesh.geometry.scale(DRIVER_SIZE, DRIVER_SIZE, DRIVER_SIZE);
  body.setSize({ height: DRIVER_SIZE, build: DRIVER_SIZE });
  return body;
}

// A passenger of one `kind` of the game, who looks like the one numbered `id` apart from `changes`.
export function createPassenger(kind, id, changes = {}) {
  const body = createPerson(
    PASSENGER_LOOKS[kind],
    createPersonMaterial({ hasPattern: true })
  );
  const { geometry } = body.mesh;
  const { position, color } = geometry.attributes;
  const pattern = new Float32Array(position.count);
  geometry.setAttribute('pattern', new THREE.BufferAttribute(pattern, 1));
  const plain = { position: position.array.slice(), color: color.array.slice() };
  const look = { ...getPassengerLook(id), ...changes };
  putOnLook(geometry, plain, look);
  body.setSize(look);
  return body;
}

// Plays through `keys` [time, numbers], where the numbers are those of createPose, with `turns` for [left, right] hands
// that have a turn of their own, as Euler angles, and `twist` for how far the upper body turns to the left. Returns a function that gives the pose at a time.
export function createActing(keys) {
  const poses = keys.map(([time, { turns = [], twist = 0, ...numbers }]) => {
    const pose = createPose(numbers);
    pose.body.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, twist));
    turns.forEach((turn, i) => {
      if (!turn) return;
      const hand = pose.hands[i === 0 ? -1 : 1];
      hand.turn.setFromEuler(new THREE.Euler(...turn, 'YXZ'));
      hand.hold = 1;
    });
    return [time, pose];
  });
  return (time) => {
    const next = poses.findIndex(([at]) => at > time);
    if (next === 0) return poses[0][1];
    if (next < 0) return poses.at(-1)[1];
    const [[from, before], [to, after]] = [poses[next - 1], poses[next]];
    return blendPoses(before, after, easeBetween(from, to, time));
  };
}

// Hides everybody whom the game itself draws: those on the footpaths, and the driver of `ride` if it is given.
export function hideGamePeople(scene, ride = null) {
  scene.traverse((object) => {
    if (object.isInstancedMesh && object.geometry.attributes.gait) object.visible = false;
  });
  ride?.model.root.traverse((object) => {
    if (object.isSkinnedMesh) object.visible = false;
  });
}
