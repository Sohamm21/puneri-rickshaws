import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { ACCIDENT, PARKED_SCOOTER } from '../../../shared/config.js';
import { getPushOut } from '../../../shared/street/footprint.js';
import { clamp } from '../../../shared/math.js';
import { getDirections } from '../../../shared/traffic/impact.js';
import {
  blendPoses,
  createScooterShape,
  getKnock,
  getKnockStrength,
  getScooterFootprint,
  readMotion,
  readPose
} from '../scooterBody.js';

const { scooter: FALL } = ACCIDENT;
const UP = new Vector3(0, 1, 0);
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
  // turns to the left.
  function add(vehicle, { place, previousPlace, velocity, side, turn }) {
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
    world.createCollider(createShape(), body);
    fallen.set(vehicle, {
      vehicle,
      body,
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

  // Call once per physics step, after world.step(). `boxes` are the vehicles of the traffic.
  function update(boxes, dt) {
    let hardest = 0;
    for (const scooter of fallen.values()) {
      keepOutOf(boxes, scooter, dt);
      const motion = readMotion(scooter.body);
      hardest = Math.max(hardest, getKnock(scooter.motion, motion));
      const isStill = motion.move.length() < STILL && motion.turn.length() < STILL;
      scooter.motion = motion;
      scooter.previous = scooter.pose;
      scooter.pose = readPose(scooter.body);
      scooter.stillFor = isStill ? scooter.stillFor + dt : scooter.stillFor;
    }
    const strength = getKnockStrength(hardest);
    if (strength !== null) onKnock(strength);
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

  return { fallen, add, remove, update, getVisibility, getPlaces, getFootprints };
}
