import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { ACCIDENT, PARKED_SCOOTER, RIVALS } from '../../../shared/config.js';
import { getShove, judgeDriveOver } from '../../../shared/lyingBike.js';
import { getPlayerSize } from '../../../shared/playerSize.js';
import { areTouching, getPushOut } from '../../../shared/street/footprint.js';
import { clamp } from '../../../shared/math.js';
import { getVehicleNumbers } from '../../../shared/vehicles.js';
import { getDirections, getTouchPoint } from '../../../shared/traffic/impact.js';
import {
  blendPoses,
  createScooterShape,
  getKnock,
  getKnockStrength,
  getOverturn,
  getScooterFootprint,
  readMotion,
  readPose,
  TOUCHES_ALL,
  TOUCHES_NO_PLAYER
} from '../scooterBody.js';

const { scooter: FALL } = ACCIDENT;
const UP = new Vector3(0, 1, 0);
// Half the width of a tyre, in metres.
const HALF_TYRE = 0.05;
// Metres a second below which a scooter lies still.
const STILL = 0.08;
// How fast it is moved out of a vehicle that it slides into, in metres a second.
const PART_SPEED = 2;

// How a scooter that faces `yaw` stands when it leans to its left by `roll` radians.
function getRotation(yaw, roll = 0) {
  const upright = new Quaternion().setFromAxisAngle(UP, yaw);
  return upright.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll));
}

// The engine and the wheels keep the weight of a scooter low, so it stays on its side instead of
// rolling over.
function createShape() {
  const { massHeight, inertia } = FALL;
  return createScooterShape({ friction: FALL.friction }).setMassProperties(
    PARKED_SCOOTER.mass,
    { x: 0, y: massHeight, z: 0 },
    { x: inertia.pitch, y: inertia.yaw, z: inertia.roll },
    { x: 0, y: 0, z: 0, w: 1 }
  );
}

// How much of the clatter of a scooter somebody at `listener` hears, from 0 to 1.
function getLoudness({ isOwn, pose: { position } }, listener) {
  if (isOwn) return 1;
  const { halfVolumeDistance, reach } = RIVALS.crash;
  const distance = Math.hypot(position.x - listener.x, position.z - listener.z);
  return distance > reach ? 0 : 1 / (1 + distance / halfVolumeDistance);
}

// Limits how fast something goes without changing its direction.
function limitSpeed({ x, z }, fastest) {
  const share = Math.min(1, fastest / Math.max(Math.hypot(x, z), 0.001));
  return { x: x * share, z: z * share };
}

// The scooters of the traffic that were knocked over. The physics engine lets them fall on their
// side, slide to a stop and be shoved about. `onKnock` is called with a strength from 0 to 1
// whenever one hits the road or anything else hard enough to be heard.
export function createFallenScooters(world, surfaceHeightAt, onKnock = () => {}) {
  const fallen = new Map();

  // Lets the scooter of `vehicle` fall at `place` { x, z, yaw, roll }, going at `velocity` { x, z }.
  // `side` is 1 to land on its right-hand side and -1 for its left, and `turn` is how fast it
  // turns to the left. `isOwn` is whether the player on this page did it.
  function add(vehicle, { place, previousPlace, velocity, side, turn, isOwn = true }) {
    const { forward } = getDirections(place.yaw);
    const { x, z } = limitSpeed(velocity, FALL.fastest);
    const rotation = getRotation(place.yaw, place.roll);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(place.x, 0.01, place.z)
        .setRotation(rotation)
        .setLinvel(x, 0, z)
        .setAngvel({
          x: forward.x * side * FALL.tipRate,
          y: turn,
          z: forward.z * side * FALL.tipRate
        })
        .setLinearDamping(FALL.slowing)
        .setAngularDamping(FALL.turnSlowing)
    );
    const collider = world.createCollider(createShape(), body);
    fallen.set(vehicle, {
      vehicle,
      isOwn,
      body,
      collider,
      // Whether the player's wheels are climbing over it. Otherwise it stops them.
      isClimbed: false,
      // Whether they came so fast that it throws a bike over.
      isThrowing: false,
      pose: readPose(body),
      previous: {
        position: new Vector3(previousPlace.x, 0, previousPlace.z),
        rotation: getRotation(previousPlace.yaw, place.roll)
      },
      motion: readMotion(body),
      stillFor: 0
    });
  }

  function remove(vehicle) {
    const scooter = fallen.get(vehicle);
    if (!scooter) return;
    world.removeRigidBody(scooter.body);
    fallen.delete(vehicle);
  }

  // Vehicles of the traffic have no bodies, so sliding into one is stopped here. `boxes` are
  // { x, z, yaw, halfWidth, halfLength }.
  function keepOutOf(boxes, { body, pose }, dt) {
    const footprint = getScooterFootprint(pose);
    for (const box of boxes) {
      const away = getPushOut(footprint, box);
      if (!away) continue;
      const { x, y, z } = body.translation();
      const slide = Math.min(away.depth, PART_SPEED * dt);
      body.setTranslation({ x: x + away.x * slide, y, z: z + away.z * slide }, true);
      const velocity = body.linvel();
      const approach = velocity.x * away.x + velocity.z * away.z;
      if (approach >= 0) continue;
      body.setLinvel(
        {
          x: velocity.x - away.x * approach,
          y: velocity.y,
          z: velocity.z - away.z * approach
        },
        true
      );
    }
  }

  // Lets the wheels of the player climb a scooter that lies in their way, if they are fast enough, and shoves it on.
  // From then on they do not collide until they are apart. `player` is a driving state, with the `vehicle` of
  // vehicles.js that is driven.
  function letPass(scooter, player) {
    const { body, collider, pose, isClimbed } = scooter;
    const footprint = getScooterFootprint(pose);
    const { forward, right } = getDirections(player.yaw);
    const { speed = 0, slip = 0, vehicle } = player;
    const { halfWidth, halfLength } = getPlayerSize(player);
    const { lean, noticeTime } = FALL.lying;
    const reach = halfLength + Math.abs(speed) * noticeTime;
    const box = { x: player.x, z: player.z, yaw: player.yaw, halfWidth };
    if (!areTouching({ ...box, halfLength: reach }, footprint)) {
      if (isClimbed) collider.setCollisionGroups(TOUCHES_ALL);
      scooter.isClimbed = false;
      return;
    }
    if (isClimbed || getOverturn(pose) < lean) return;
    // If only the bodywork brushes it, there is nothing to climb.
    const wheels = getVehicleNumbers(vehicle).rearWheelX + HALF_TYRE;
    if (!areTouching({ ...box, halfWidth: wheels, halfLength: reach }, footprint)) return;
    const move = body.linvel();
    const closing = Math.abs(speed - move.x * forward.x - move.z * forward.z);
    const verdict = judgeDriveOver(closing, vehicle);
    if (verdict === 'stop') return;
    scooter.isClimbed = true;
    scooter.isThrowing = verdict === 'fall';
    collider.setCollisionGroups(TOUCHES_NO_PLAYER);
    const velocity = {
      x: forward.x * speed + right.x * slip,
      z: forward.z * speed + right.z * slip
    };
    const point = getTouchPoint({ ...box, halfLength }, footprint);
    const { push, turn } = getShove(velocity, vehicle, point, footprint);
    const spin = body.angvel();
    body.setLinvel({ x: move.x + push.x, y: move.y, z: move.z + push.z }, true);
    body.setAngvel({ x: spin.x, y: spin.y + turn, z: spin.z }, true);
  }

  // Call once per physics step, after world.step(). `boxes` are the vehicles of the traffic, and
  // `player` is the driving state of the player, as for letPass.
  function update(boxes, player, dt) {
    let loudest = null;
    for (const scooter of fallen.values()) {
      keepOutOf(boxes, scooter, dt);
      letPass(scooter, player);
      const motion = readMotion(scooter.body);
      const strength = getKnockStrength(getKnock(scooter.motion, motion));
      const share = getLoudness(scooter, player);
      if (strength !== null && share > 0) loudest = Math.max(loudest, strength * share);
      const isStill = motion.move.length() < STILL && motion.turn.length() < STILL;
      scooter.motion = motion;
      scooter.previous = scooter.pose;
      scooter.pose = readPose(scooter.body);
      scooter.stillFor = isStill ? scooter.stillFor + dt : scooter.stillFor;
    }
    if (loudest !== null) onKnock(loudest);
  }

  // 1 until a scooter has lain there for a while, then fading to 0.
  function getVisibility(vehicle) {
    const { stillFor } = fallen.get(vehicle);
    return clamp(1 - (stillFor - FALL.lyingTime) / FALL.fadeTime, 0, 1);
  }

  // Where to draw every one, `progress` of the way between two steps, as { vehicle, position,
  // rotation, visibility }.
  function getPlaces(progress) {
    return [...fallen.values()].map(({ vehicle, previous, pose }) => ({
      vehicle,
      ...blendPoses(previous, pose, progress, surfaceHeightAt),
      visibility: getVisibility(vehicle)
    }));
  }

  // The ground each one covers, as { x, z, yaw, halfWidth, halfLength }.
  function getFootprints() {
    return [...fallen.values()]
      .filter(({ vehicle }) => getVisibility(vehicle) > 0.5)
      .map(({ pose }) => getScooterFootprint(pose));
  }

  // Those that the player is driving over, for suspension.js. `isThrowing` is true if that throws their bike over.
  function getClimbed() {
    return [...fallen.values()]
      .filter(({ isClimbed }) => isClimbed)
      .map(({ pose, isThrowing }) => ({
        ...getScooterFootprint(pose),
        isThrowing,
        isBike: true
      }));
  }

  return {
    fallen,
    add,
    remove,
    update,
    getVisibility,
    getPlaces,
    getFootprints,
    getClimbed
  };
}
