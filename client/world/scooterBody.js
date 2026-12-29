import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { PARKED_SCOOTER } from '../../shared/config.js';
import { SCOOTER_FOOTPRINT } from '../../shared/street/scooterParking.js';
import { clamp, lerp } from '../../shared/math.js';

const { halfWidth: HALF_WIDTH, halfLength: HALF_LENGTH } = SCOOTER_FOOTPRINT;
// Outline from the stand up to the mirrors: [height, half width, half length]. The narrow foot is
// what makes a scooter easy to tip over.
const OUTLINE = [
  [0, 0.06, 0.62],
  [0.45, 0.24, HALF_LENGTH],
  [0.95, HALF_WIDTH, 0.6],
  [1.08, 0.2, 0.4]
];
// What the physics engine lets collide: 16 bits for what something is, and 16 for what it touches. Only the player's
// vehicle has a bit of its own, so that a scooter can let it pass and still lie on the road.
const PLAYER_BIT = 0x0002;
const EVERYTHING = 0xffff;
export const PLAYER_GROUPS = ((PLAYER_BIT << 16) | EVERYTHING) >>> 0;
export const TOUCHES_ALL = 0xffffffff;
export const TOUCHES_NO_PLAYER = ((EVERYTHING << 16) | (EVERYTHING & ~PLAYER_BIT)) >>> 0;
const LYING_HALF_WIDTH = OUTLINE.at(-1)[0] / 2;
const UP = new Vector3(0, 1, 0);

// The solid shape of a scooter without its riders.
export function createScooterShape({ friction = PARKED_SCOOTER.friction } = {}) {
  const corners = OUTLINE.flatMap(([y, x, z]) =>
    [-1, 1].flatMap((side) => [...[side * x, y, -z], ...[side * x, y, z]])
  );
  return RAPIER.ColliderDesc.convexHull(new Float32Array(corners))
    .setMass(PARKED_SCOOTER.mass)
    .setFriction(friction);
}

// Where a body is now: its foot, and how it is turned.
export function readPose(body) {
  const { x, y, z } = body.translation();
  const { x: turnX, y: turnY, z: turnZ, w } = body.rotation();
  return {
    position: new Vector3(x, y, z),
    rotation: new Quaternion(turnX, turnY, turnZ, w)
  };
}

// How a body moves and turns now.
export function readMotion(body) {
  const { x, y, z } = body.linvel();
  const turn = body.angvel();
  return { move: new Vector3(x, y, z), turn: new Vector3(turn.x, turn.y, turn.z) };
}

// How suddenly a scooter's movement changed between two steps, in metres a second.
export function getKnock(before, now) {
  // Turning moves the handlebars about as fast as the radians a second.
  return now.move.distanceTo(before.move) + now.turn.distanceTo(before.turn) * 0.5;
}

// How loud a knock is, from 0 to 1, or null if it cannot be heard.
export function getKnockStrength(knock) {
  const { least, loudest } = PARKED_SCOOTER.knock;
  return knock > least ? clamp((knock - least) / (loudest - least), 0, 1) : null;
}

// How far over a scooter is, in radians. 0 is upright.
export function getOverturn({ rotation }) {
  return UP.clone().applyQuaternion(rotation).angleTo(UP);
}

// The ground a scooter covers, wider the further it has gone over.
export function getScooterFootprint({ position, rotation }) {
  const up = UP.clone().applyQuaternion(rotation);
  const nose = new Vector3(0, 0, -1).applyQuaternion(rotation);
  const middle = position.clone().addScaledVector(up, LYING_HALF_WIDTH);
  return {
    x: middle.x,
    z: middle.z,
    yaw: Math.atan2(-nose.x, -nose.z),
    halfWidth: lerp(LYING_HALF_WIDTH, HALF_WIDTH, Math.abs(up.y)),
    halfLength: HALF_LENGTH
  };
}

// A pose part of the way from one to another, standing on ground that is as high as
// `surfaceHeightAt` says, because it is flat for physics.
export function blendPoses(from, to, progress, surfaceHeightAt) {
  const position = from.position.clone().lerp(to.position, progress);
  position.y += surfaceHeightAt(position.x, position.z);
  return { position, rotation: from.rotation.clone().slerp(to.rotation, progress) };
}
