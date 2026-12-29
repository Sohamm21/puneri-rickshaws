import * as THREE from 'three';
import { GRIP, JOINTS } from './bodyShape.js';
import { createLap } from './kurti.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const { smoothstep } = THREE.MathUtils;
// A sitting shirt bunches up in front instead of going through the thighs.
const LAP_CLOTH = { height: 0.35, forward: 0.03 };
// Hands lie on top of the bar with their wrists a little higher.
const HAND_DIRECTION = new THREE.Vector3(0, -0.22, -1).normalize();

// Where a joint is on somebody who stands, on the left (-1) or right (1).
const getJoint = ({ x, y, z }, side) => new THREE.Vector3(side * x, y, z);

const STANDING = Object.fromEntries(
  [-1, 1].map((side) => [
    side,
    Object.fromEntries(
      Object.entries(JOINTS).map(([name, joint]) => [name, getJoint(joint, side)])
    )
  ])
);

// Turn that points a bone of a standing person along `direction`, without twisting it: what was
// on its right stays as far to the right as it can.
export function aim(standingDirection, direction) {
  const getBasis = (along) => {
    const back = RIGHT.clone().cross(along).normalize();
    return new THREE.Matrix4().makeBasis(back.clone().cross(along).negate(), along, back);
  };
  const from = new THREE.Quaternion().setFromRotationMatrix(getBasis(standingDirection));
  const to = new THREE.Quaternion().setFromRotationMatrix(getBasis(direction));
  return to.multiply(from.invert());
}

// Where the elbow is when an arm of two lengths goes from `shoulder` to `wrist`, on the side of
// `hint`. An arm that is too short is stretched straight.
function findElbow(shoulder, wrist, hint, upperLength, forearmLength) {
  const along = wrist.clone().sub(shoulder);
  const distance = along.length();
  along.normalize();
  if (distance >= upperLength + forearmLength) {
    const share = upperLength / (upperLength + forearmLength);
    return shoulder.clone().addScaledVector(along, distance * share);
  }
  const reach = (upperLength ** 2 - forearmLength ** 2 + distance ** 2) / (2 * distance);
  const bend = Math.sqrt(Math.max(0, upperLength ** 2 - reach ** 2));
  const outward = hint.clone().sub(shoulder);
  outward.addScaledVector(along, -outward.dot(along)).normalize();
  return shoulder.clone().addScaledVector(along, reach).addScaledVector(outward, bend);
}

// A bone between two joints that has been moved: how it is turned and stretched.
function createBone(standingStart, standingEnd, start, end) {
  const standingDirection = standingEnd.clone().sub(standingStart);
  const direction = end.clone().sub(start);
  const stretch = direction.length() / standingDirection.length();
  return {
    turn: aim(standingDirection.normalize(), direction.normalize()),
    stretch
  };
}

// Where a point in the hand of somebody standing has to be, to end up `offset` metres from the
// middle of the grip once the hand holds a bar.
export function getPointInHand(side, offset) {
  return new THREE.Vector3(0, -GRIP.down, GRIP.back)
    .add(STANDING[side].wrist)
    .add(offset.clone().applyQuaternion(aim(DOWN, HAND_DIRECTION).invert()));
}

// The bones of an arm whose hand holds a bar at `hand`, which is turned by `barTurn` radians.
export function poseArm(side, shoulder, hand, elbowHint, barTurn = 0) {
  const standing = STANDING[side];
  const handTurn = new THREE.Quaternion()
    .setFromAxisAngle(UP, barTurn)
    .multiply(aim(DOWN, HAND_DIRECTION));
  const wrist = new THREE.Vector3(0, GRIP.down, -GRIP.back)
    .applyQuaternion(handTurn)
    .add(hand);
  const elbow = findElbow(
    shoulder,
    wrist,
    elbowHint,
    standing.shoulder.distanceTo(standing.elbow),
    standing.elbow.distanceTo(standing.wrist)
  );
  return {
    shoulder,
    elbow,
    wrist,
    upper: createBone(standing.shoulder, standing.elbow, shoulder, elbow),
    forearm: createBone(standing.elbow, standing.wrist, elbow, wrist),
    hand: { turn: handTurn, stretch: 1 }
  };
}

// How much a point at height y belongs to what is below a joint, from 0 to 1.
const getShareBelow = (y, height, reach) =>
  1 - smoothstep(y, height - reach, height + reach);

// The bones that move a point of an arm, as shares that add up to 1.
export function getArmShares(y) {
  const upper = getShareBelow(y, 1.4, 0.045);
  const forearm = getShareBelow(y, JOINTS.elbow.y, 0.05);
  const hand = getShareBelow(y, JOINTS.wrist.y, 0.025);
  return { body: 1 - upper, upper: upper - forearm, forearm: forearm - hand, hand };
}

// Somebody sitting. `seat` is { hip: { y, z }, lean, knee, foot, elbow, hand }: where the hips
// are, how far they lean forward in radians, and where their right limbs reach, as
// [across, up, back]. Feet are the soles below the ankle. `lap` is for somebody in a kurti: the
// `seatHeight` and `nearest` of kurti.js. Returns `bend`, which moves a shape of
// personModel.js from standing to sitting, and the `arms` by side.
export function createSeatedPose({ hip, lean, knee, foot, elbow, hand, lap }) {
  const hipMiddle = new THREE.Vector3(0, hip.y, hip.z);
  const standingHip = new THREE.Vector3(0, JOINTS.hip.y, 0);
  const upright = new THREE.Quaternion();
  const bodyTurn = new THREE.Quaternion().setFromAxisAngle(RIGHT, -lean);
  const mirror = ([across, up, back], side) => new THREE.Vector3(side * across, up, back);
  const toSeat = (point) =>
    point.clone().sub(standingHip).applyQuaternion(bodyTurn).add(hipMiddle);
  const neck = toSeat(STANDING[1].neck);

  const legs = {};
  const arms = {};
  for (const side of [-1, 1]) {
    const standing = STANDING[side];
    const hipJoint = hipMiddle.clone().setX(standing.hip.x);
    const kneeJoint = mirror(knee, side);
    const ankle = mirror(foot, side).add(new THREE.Vector3(0, JOINTS.ankle.y, 0));
    legs[side] = {
      knee: kneeJoint,
      ankle,
      thigh: createBone(standing.hip, standing.knee, hipJoint, kneeJoint),
      shin: createBone(standing.knee, standing.ankle, kneeJoint, ankle)
    };
    arms[side] = poseArm(
      side,
      toSeat(standing.shoulder),
      mirror(hand, side),
      mirror(elbow, side)
    );
  }

  const layKurti =
    lap &&
    createLap({
      ...lap,
      thighs: { hip: hipMiddle.clone().setX(JOINTS.hip.x), knee: legs[1].knee },
      toSeat
    });
  const turn = new THREE.Quaternion();
  const offset = new THREE.Vector3();

  // Turns `point` round a joint, part of the way from one bone to the next one.
  function turnRound(point, standingJoint, joint, above, below, share) {
    turn.slerpQuaternions(above.turn, below.turn, share);
    const along = above.stretch + (below.stretch - above.stretch) * share;
    offset.copy(point).sub(standingJoint);
    offset.y *= along;
    point.copy(offset.applyQuaternion(turn)).add(joint);
  }

  const body = { turn: bodyTurn, stretch: 1 };
  const flat = { turn: upright, stretch: 1 };

  function placeArm(point, side) {
    const { y } = point;
    const standing = STANDING[side];
    const { shoulder, elbow: elbowJoint, wrist, upper, forearm, hand: palm } = arms[side];
    if (y < 0.88) {
      const share = getShareBelow(y, JOINTS.wrist.y, 0.025);
      turnRound(point, standing.wrist, wrist, forearm, palm, share);
    } else if (y < 1.25) {
      const share = getShareBelow(y, JOINTS.elbow.y, 0.05);
      turnRound(point, standing.elbow, elbowJoint, upper, forearm, share);
    } else {
      const share = getShareBelow(y, 1.4, 0.045);
      turnRound(point, standing.shoulder, shoulder, body, upper, share);
    }
  }

  function placeLeg(point, side) {
    const { y } = point;
    const { knee: kneeJoint, ankle, thigh, shin } = legs[side];
    if (y < 0.2) {
      const share = getShareBelow(y, 0.11, 0.03);
      turnRound(point, STANDING[side].ankle, ankle, shin, flat, share);
    } else {
      const share = getShareBelow(y, JOINTS.knee.y, 0.07);
      turnRound(point, STANDING[side].knee, kneeJoint, thigh, shin, share);
    }
  }

  function placeBody(point, isCloth) {
    if (isCloth && layKurti?.(point)) return;
    if (isCloth && !lap && point.y < JOINTS.hip.y && point.z < 0) {
      const drop = JOINTS.hip.y - point.y;
      point.y = JOINTS.hip.y - drop * LAP_CLOTH.height;
      point.z -= LAP_CLOTH.forward * Math.min(1, drop / 0.05);
    }
    // The head stays level while the back leans.
    const share = smoothstep(point.y, 1.45, 1.54);
    if (share > 0) turnRound(point, STANDING[1].neck, neck, body, flat, share);
    else turnRound(point, standingHip, hipMiddle, body, body, 0);
  }

  // Moves every vertex of a shape. Those of arms and legs are told by their `limb`.
  function bend(geometry) {
    const { position, limb, surface } = geometry.attributes;
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      const side = point.x < 0 ? -1 : 1;
      if (limb.getW(i) > 0) placeArm(point, side);
      else if (limb.getX(i) !== 0) placeLeg(point, side);
      else placeBody(point, surface.getY(i) !== 0);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  return { bend, arms, neck };
}
