import * as THREE from 'three';
import { bendLimb } from '../../../client/bike/riderBody.js';
import { easeBetween } from '../../../shared/math.js';
import { getShareAlong, limb } from './field.js';

// The bones of a sculpted person, who takes the poses of client/bike/riderPoses.js. Every shape is one skin from end to
// end, so that nothing can come apart at a joint.

export const SIDES = [-1, 1];
const DOWN = new THREE.Vector3(0, -1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const LIMBS = {
  arm: { bones: ['Upper', 'Forearm', 'Hand'], joints: ['shoulder', 'elbow', 'wrist'] },
  leg: { bones: ['Thigh', 'Shin', 'Foot'], joints: ['hip', 'knee', 'ankle'] }
};
const vector = (values) => new THREE.Vector3(...values);

// The turn of something that hangs down to a `direction`.
export const aimDown = (direction) =>
  new THREE.Quaternion().setFromUnitVectors(DOWN, direction.clone().normalize());

// Where the joints of one side are, from those of the right side.
export const mirrorJoints = (joints, side) =>
  Object.fromEntries(
    Object.entries(joints).map(([name, [x, y, z]]) => [name, [x * side, y, z]])
  );

// Which bones move a place on the arm of a `side`, as { bone: share }: soft at the shoulder and the elbow, and spread over
// a part of the forearm for the turn of the hand.
export function weighArm(x, y, z, { shoulder, elbow, wrist }, side) {
  // How many metres a place is beyond `from`, on the way to `to`.
  const getBeyond = (from, to) => {
    const way = vector(to).sub(vector(from));
    const length = way.length();
    const beyond = (x - from[0]) * way.x + (y - from[1]) * way.y + (z - from[2]) * way.z;
    return { beyond: beyond / length, length };
  };
  const upper = easeBetween(-0.05, 0.075, getBeyond(shoulder, elbow).beyond);
  const { beyond, length } = getBeyond(elbow, wrist);
  const forearm = easeBetween(-0.055, 0.055, beyond);
  const hand = easeBetween(-0.1, 0.008, beyond - length);
  return {
    body: 1 - upper,
    [`Upper${side}`]: upper * (1 - forearm),
    [`Forearm${side}`]: upper * forearm * (1 - hand),
    [`Hand${side}`]: upper * forearm * hand
  };
}

// The same for cloth: what lies beside the arm belongs to the body, and stays there when the arm goes up.
export function weighSleeve(x, y, z, joints, side) {
  const { shoulder, elbow } = joints;
  const away = limb(x, y, z, shoulder, elbow, 0, 0);
  const share = easeBetween(0.1, 0.066, away) * easeBetween(0.07, 0.12, Math.abs(x));
  const weights = weighArm(x, y, z, joints, side);
  for (const bone of Object.keys(weights)) weights[bone] *= share;
  weights.body += 1 - share;
  return weights;
}

// The same for a leg, down to the ankle.
export function weighLeg(x, y, z, { hip, knee, ankle }, side) {
  const toKnee = getShareAlong(x, y, z, hip, knee);
  const toAnkle = getShareAlong(x, y, z, knee, ankle);
  const thigh = easeBetween(0, 0.35, toKnee);
  const shin = easeBetween(0, 0.3, toAnkle);
  return {
    body: 1 - thigh,
    [`Thigh${side}`]: thigh * (1 - shin),
    [`Shin${side}`]: thigh * shin
  };
}

// Ties every point of a shape to the four bones that move it most.
function addSkinning(geometry, names, weigh) {
  const { position } = geometry.attributes;
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const shares = weigh(position.getX(i), position.getY(i), position.getZ(i));
    const strongest = Object.entries(shares)
      .filter(([, share]) => share > 0.001)
      .sort(([, one], [, other]) => other - one)
      .slice(0, 4);
    const sum = strongest.reduce((whole, [, share]) => whole + share, 0);
    strongest.forEach(([name, share], slot) => {
      indices[i * 4 + slot] = names.indexOf(name);
      weights[i * 4 + slot] = share / sum;
    });
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
}

// Where each bone was, and how it was turned, while the person was sculpted.
function getStarts({ neck, hip, tail }, sides) {
  const straight = new THREE.Quaternion();
  const starts = {
    body: { at: vector(hip), turn: straight },
    neck: { at: vector(neck), turn: straight }
  };
  if (tail) starts.tail = { at: vector(tail), turn: straight };
  for (const side of SIDES)
    for (const { bones, joints } of Object.values(LIMBS)) {
      const [root, middle, tip] = joints.map((name) => vector(sides[side][name]));
      const lower = aimDown(tip.clone().sub(middle));
      starts[bones[0] + side] = { at: root, turn: aimDown(middle.clone().sub(root)) };
      starts[bones[1] + side] = { at: middle, turn: lower };
      // A foot was level, and a hand goes on in the direction of its arm.
      starts[bones[2] + side] = {
        at: tip,
        turn: bones[2] === 'Foot' ? straight : lower
      };
    }
  return starts;
}

// Puts a person together. `joints` say where those of the right side are while the `parts` are as they were sculpted, each
// { geometry, material, weigh }, with `weigh` as weighArm. `hangs` are things that hang from a bone and stay upright, as
// { object, bone, at }. Returns `group`, `setPose`, and `getArms` for checks: where the joints of the arms are.
export function createFigure({ joints, neck, hip, tail = null, parts, hangs = [] }) {
  const sides = Object.fromEntries(
    SIDES.map((side) => [side, mirrorJoints(joints, side)])
  );
  const starts = getStarts({ neck, hip, tail }, sides);
  const names = Object.keys(starts);
  const bones = Object.fromEntries(names.map((name) => [name, new THREE.Bone()]));
  const skeleton = new THREE.Skeleton(
    Object.values(bones),
    Object.values(starts).map(({ at, turn }) =>
      new THREE.Matrix4().compose(at, turn, ONE).invert()
    )
  );
  const group = new THREE.Group().add(...Object.values(bones));
  for (const { geometry, material, weigh } of parts) {
    addSkinning(geometry, names, weigh);
    const mesh = new THREE.SkinnedMesh(geometry, material);
    Object.assign(mesh, { frustumCulled: false, castShadow: true, receiveShadow: true });
    mesh.bind(skeleton, new THREE.Matrix4());
    group.add(mesh);
  }
  if (hangs.length > 0) group.add(...hangs.map(({ object }) => object));
  const arms = {};
  const breeze = new THREE.Quaternion();

  // Where something fixed to the body is.
  const onBody = (pose, place) =>
    place.clone().sub(starts.body.at).applyQuaternion(pose.body).add(pose.hip);

  function setLimb(pose, side, limb, { end, hint, turn, hold = 1 }) {
    const [root, middle, tip] = limb.joints.map((name) => vector(sides[side][name]));
    const [upper, lower, last] = limb.bones.map((name) => bones[name + side]);
    const lengths = [root.distanceTo(middle), middle.distanceTo(tip)];
    const start = onBody(pose, root);
    const bent = bendLimb(start, end, hint, ...lengths);
    // Turned along with the body first, so that an arm does not twist when somebody turns round.
    const back = pose.body.clone().invert();
    const aim = (from, to) =>
      pose.body.clone().multiply(aimDown(to.clone().sub(from).applyQuaternion(back)));
    upper.position.copy(start);
    upper.quaternion.copy(aim(start, bent.middle));
    lower.position.copy(bent.middle);
    lower.quaternion.copy(aim(bent.middle, bent.end));
    last.position.copy(bent.end);
    last.quaternion.slerpQuaternions(lower.quaternion, turn, hold);
    if (limb === LIMBS.arm) arms[side] = { start, ...bent, wanted: end.clone(), lengths };
  }

  // Blows a loose end of cloth away from the back, by these angles to the `back` and to the left (`aside`).
  function setBreeze({ back = 0, aside = 0 }) {
    breeze.setFromEuler(new THREE.Euler(-back, 0, -aside));
  }

  // A loose end hangs from the body at `tail`, goes along with the left leg by half, and flies in the breeze.
  function hangTail(pose) {
    const leg = bones['Thigh-1'].quaternion
      .clone()
      .multiply(starts['Thigh-1'].turn.clone().invert());
    bones.tail.position.copy(onBody(pose, starts.tail.at));
    bones.tail.quaternion.slerpQuaternions(pose.body, leg, 0.5).multiply(breeze);
  }

  function setPose(pose) {
    bones.body.position.copy(pose.hip);
    bones.body.quaternion.copy(pose.body);
    bones.neck.position.copy(onBody(pose, starts.neck.at));
    bones.neck.quaternion.copy(pose.head);
    for (const side of SIDES) {
      setLimb(pose, side, LIMBS.arm, pose.hands[side]);
      setLimb(pose, side, LIMBS.leg, pose.feet[side]);
    }
    if (tail) hangTail(pose);
    const facing = new THREE.Euler().setFromQuaternion(pose.body, 'YXZ');
    for (const { object, bone, at } of hangs) {
      const { position, quaternion } = bones[bone];
      object.position.copy(vector(at)).applyQuaternion(quaternion).add(position);
      object.rotation.set(0, facing.y, 0);
    }
  }

  return { group, setPose, setBreeze, getArms: () => arms };
}
