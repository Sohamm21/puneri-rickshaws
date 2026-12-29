import * as THREE from 'three';
import { easeBetween } from '../../shared/math.js';
import { JOINTS } from '../world/street/bodyShape.js';
import { HANGS_LOOSE } from '../world/street/walkCycle.js';
import { aim } from '../world/street/personPose.js';
import { bendLimb, SIDES } from './riderBody.js';

// The legs of the rider as bones that can leave the pegs, for the seated shape of rider.js. Feet come from
// feet.js, as places on the road.

// The `Knee` turns half as far as the shin, so that a sharply bent knee keeps its shape.
// The `Hem` turns with the thigh too, and carries the clothes round the hip.
const PARTS = ['Thigh', 'Knee', 'Shin', 'Foot'];
const BONES = [...PARTS, 'Hem'];
const START_OF = { Thigh: 'hip', Knee: 'knee', Shin: 'knee', Foot: 'ankle' };
const { smoothstep } = THREE.MathUtils;
// Below which height clothes go along with the thighs, and over how many metres that begins.
const HIP = { none: 0.98, reach: 0.16 };
const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

// Soles from the ankle: how far ahead the ball of the foot is, and how far behind the heel.
const BALL = 0.115;
const HEEL = 0.055;
// The toes ahead of the ball, which would go into the road once the heel is up.
const TOES = 0.064;
const ANKLE = JOINTS.ankle.y;
// Toes point out a little. The steepest road that a sole lies flat on, in radians.
const TOES_OUT = 0.16;
const STEEPEST = 0.3;
// How far the heel can come up for a leg that is too short, and how straight a leg gets.
const HIGHEST_HEEL = 0.7;
const LONGEST = 0.992;
// A step: how high the foot goes, in metres, and how far its heel is up, in radians.
const STEP = { height: 0.075, heel: 0.4 };
// He slides forward and down on the seat to reach the road.
const SLIDE = new THREE.Vector3(0, -0.018, -0.03);
// Where a knee points while the foot is on the road, seen from the hip.
const KNEE = [0.32, -0.4, -0.6];
// How far a foot rises off its peg first, in metres.
const OFF_PEG = 0.025;

const getJoint = (name, side) => {
  const { x, y, z } = JOINTS[name];
  return new THREE.Vector3(side * x, y, z);
};
const turnUp = (angle) => new THREE.Quaternion().setFromAxisAngle(RIGHT, angle);

// Which bones move a point of a leg at this height on somebody who stands.
function getLegShares(y) {
  const below = 1 - smoothstep(y, JOINTS.knee.y - 0.075, JOINTS.knee.y + 0.075);
  const foot = 1 - smoothstep(y, 0.08, 0.14);
  const Shin = Math.max(0, 2 * below - 1);
  return {
    Thigh: Math.max(0, 1 - 2 * below),
    Knee: 1 - Math.abs(2 * below - 1),
    Shin: Shin - foot,
    Foot: foot
  };
}

// How much a point this high on somebody who stands goes along with the thigh. Shirt and trousers share it,
// so that neither shows through the other.
const getThighShare = (y) => 1 - smoothstep(y, HIP.none - HIP.reach, HIP.none);

// The bones of a shape of seatedSkin.js that move the hips and the back, as [bone, share].
function getBodyShares(y) {
  const waist = smoothstep(y, 0.86, 1.1);
  return [
    [0, 1 - waist],
    [1, waist]
  ];
}

// Ties the legs and the hem of the shirt of a shape of seatedSkin.js to the bones of createLegs, which
// come after `firstBone` others. What bends below the hip is first stretched out again as on somebody
// who stands. `seat` is that of rider.js.
export function tieLegs(geometry, firstBone, seat) {
  const { position, rest, normal, limb, surface, skinIndex, skinWeight } =
    geometry.attributes;
  const lean = turnUp(-seat.lean);
  const standing = new THREE.BufferGeometry()
    .setAttribute('position', rest)
    .setIndex(geometry.index);
  standing.computeVertexNormals();
  const point = new THREE.Vector3();
  const facing = new THREE.Vector3();
  const boneOf = (part, side) =>
    firstBone + BONES.indexOf(part) + (side < 0 ? 0 : BONES.length);

  function tie(i, shares) {
    for (let slot = 0; slot < 4; slot++) {
      const [bone, share] = shares[slot] ?? [0, 0];
      skinIndex.setComponent(i, slot, bone);
      skinWeight.setComponent(i, slot, share);
    }
    position.setXYZ(i, point.x, point.y, point.z);
    normal.setXYZ(i, facing.x, facing.y, facing.z);
  }

  for (let i = 0; i < rest.count; i++) {
    if (limb.getW(i) > 0) continue;
    point.fromBufferAttribute(rest, i);
    facing.fromBufferAttribute(standing.attributes.normal, i);
    const { x, y } = point;
    const onThigh = getThighShare(y);
    const isLeg = limb.getX(i) !== 0;
    const isShirt = !isLeg && surface.getY(i) !== 0 && limb.getZ(i) !== HANGS_LOOSE;
    if (isLeg && onThigh === 1) {
      const shares = getLegShares(y);
      tie(
        i,
        PARTS.map((part) => [boneOf(part, x), shares[part]])
      );
    } else if (isLeg || (isShirt && onThigh > 0)) {
      const right = isLeg ? Number(x >= 0) : smoothstep(x, -0.07, 0.07);
      point.y -= JOINTS.hip.y;
      point.applyQuaternion(lean);
      point.y += seat.hip.y;
      point.z += seat.hip.z;
      facing.applyQuaternion(lean);
      tie(i, [
        ...getBodyShares(y).map(([bone, share]) => [bone, share * (1 - onThigh)]),
        [boneOf('Hem', -1), onThigh * (1 - right)],
        [boneOf('Hem', 1), onThigh * right]
      ]);
    }
  }
  return geometry;
}

// How a shoe stands on the road at `foot` of feet.js, with `hip` in the world. The heel comes up as far
// as the leg would otherwise be too short. Returns the ankle and how the shoe is turned.
export function standFoot({ x, z, yaw, side, lift, floating }, hip, reach, getHeight) {
  const facing = new THREE.Quaternion().setFromAxisAngle(UP, yaw - side * TOES_OUT);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(facing);
  const heightAt = (ahead) => getHeight(x + forward.x * ahead, z + forward.z * ahead);
  const [toe, middle, heel] = [heightAt(BALL), heightAt(0), heightAt(-HEEL)];
  const wanted = Math.atan2(toe - heel, BALL + HEEL);
  // On the edge of a footpath it stays level, on the higher side.
  const slope = Math.abs(wanted) < STEEPEST ? wanted : 0;
  const ground = slope === wanted ? toe : Math.max(toe, middle, heel);
  const ball = new THREE.Vector3(x, 0, z).addScaledVector(forward, BALL);
  ball.y = ground + floating + lift * STEP.height;

  const place = (heelUp) => {
    const turn = facing.clone().multiply(turnUp(slope - heelUp));
    const end = new THREE.Vector3(0, ANKLE, BALL).applyQuaternion(turn).add(ball);
    end.y += TOES * Math.sin(heelUp);
    return { end, turn };
  };
  const isInReach = ({ end }) => end.distanceTo(hip) <= reach;
  let least = lift * STEP.heel;
  let placed = place(least);
  if (isInReach(placed)) return placed;
  let most = HIGHEST_HEEL;
  for (let i = 0; i < 12; i++) {
    const angle = (least + most) / 2;
    if (isInReach(place(angle))) most = angle;
    else least = angle;
  }
  placed = place(most);
  return placed;
}

// Bones for both legs, and where they are on the pegs. `seat` is that of rider.js.
export function createLegs(seat) {
  const legs = SIDES.map((side) => {
    const joints = Object.fromEntries(
      ['hip', 'knee', 'ankle'].map((name) => [name, getJoint(name, side)])
    );
    const mirror = ([across, up, back]) => new THREE.Vector3(side * across, up, back);
    const thigh = joints.knee.clone().sub(joints.hip);
    const shin = joints.ankle.clone().sub(joints.knee);
    return {
      side,
      joints,
      lengths: [thigh.length(), shin.length()],
      directions: [thigh.normalize(), shin.normalize()],
      hip: new THREE.Vector3(side * JOINTS.hip.x, seat.hip.y, seat.hip.z),
      peg: {
        end: mirror(seat.foot).add(new THREE.Vector3(0, ANKLE, 0)),
        hint: mirror(seat.knee),
        turn: new THREE.Quaternion()
      },
      shown: null
    };
  });
  const bones = {};
  for (const { side, joints, hip } of legs) {
    for (const part of PARTS) {
      const bone = new THREE.Bone();
      // Skins are tied to them as somebody stands.
      bone.position.copy(joints[START_OF[part]]);
      bones[part + side] = bone;
    }
    const hem = new THREE.Bone();
    hem.position.copy(hip);
    hem.quaternion.copy(turnUp(-seat.lean));
    bones[`Hem${side}`] = hem;
  }

  // Lays the bones of a leg from its hip to an ankle.
  function layLeg({ side, directions, lengths }, hip, { end, hint, turn }) {
    const { middle: knee, end: ankle } = bendLimb(hip, end, hint, ...lengths);
    const turns = [
      aim(directions[0], knee.clone().sub(hip).normalize()),
      aim(directions[1], ankle.clone().sub(knee).normalize())
    ];
    const lay = (part, at, turned) => {
      bones[part + side].position.copy(at);
      bones[part + side].quaternion.copy(turned);
    };
    lay('Thigh', hip, turns[0]);
    lay('Knee', knee, turns[0].clone().slerp(turns[1], 0.5));
    lay('Shin', knee, turns[1]);
    lay('Foot', ankle, turn);
    lay('Hem', hip, turns[0]);
  }

  // Between the peg and the road. A foot goes out past the end of its peg before it goes down.
  function blend({ side, peg }, hip, road, down) {
    const out = easeBetween(0, 0.5, down);
    const low = easeBetween(0.2, 1, down);
    const share = easeBetween(0, 1, down);
    const hint = new THREE.Vector3(side * KNEE[0], KNEE[1], KNEE[2]).add(hip);
    return {
      end: new THREE.Vector3(
        peg.end.x + (road.end.x - peg.end.x) * out,
        peg.end.y + (road.end.y - peg.end.y) * low + OFF_PEG * Math.sin(Math.PI * out),
        peg.end.z + (road.end.z - peg.end.z) * share
      ),
      hint: peg.hint.clone().lerp(hint, share),
      turn: peg.turn.clone().slerp(road.turn, share)
    };
  }

  // Puts the feet where those of feet.js are, or on the pegs with null, for a bike with this `matrix`
  // in the world. Returns how far he slides on the seat.
  function setFeet(feet, matrix, getHeight) {
    const slide = new THREE.Vector3();
    if (!feet) {
      for (const leg of legs) {
        leg.shown = leg.peg;
        layLeg(leg, leg.hip, leg.peg);
      }
      return slide;
    }
    const mostDown = Math.max(...feet.map(({ down }) => down));
    slide.copy(SLIDE).multiplyScalar(easeBetween(0, 1, mostDown));
    const toBike = matrix.clone().invert();
    const turnToBike = new THREE.Quaternion().setFromRotationMatrix(toBike);
    for (const leg of legs) {
      const foot = feet.find(({ side }) => side === leg.side);
      const hip = leg.hip.clone().add(slide);
      const reach = (leg.lengths[0] + leg.lengths[1]) * LONGEST;
      const inWorld = hip.clone().applyMatrix4(matrix);
      const { end, turn } = standFoot(foot, inWorld, reach, getHeight);
      const road = { end: end.applyMatrix4(toBike), turn: turn.premultiply(turnToBike) };
      leg.shown = foot.down === 0 ? leg.peg : blend(leg, hip, road, foot.down);
      layLeg(leg, hip, leg.shown);
    }
    return slide;
  }

  // Both feet by side as in a pose of riderPoses.js, `back` metres further back.
  function getPose(back = 0) {
    const shift = new THREE.Vector3(0, 0, back);
    return Object.fromEntries(
      legs.map(({ side, shown: { end, hint, turn } }) => [
        side,
        { end: end.clone().add(shift), hint: hint.clone().add(shift), turn: turn.clone() }
      ])
    );
  }

  return { bones, setFeet, getPose };
}
