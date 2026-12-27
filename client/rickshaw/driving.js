import RAPIER from '@dimforge/rapier3d-compat';
import { RICKSHAW } from '../../shared/config.js';
import { clamp, lerp, moveTowards, smoothingFactor } from '../../shared/math.js';

const ORIGIN = { x: 0, z: 0, yaw: 0 };
const FALL_LIMIT = -5;

function rotationFromYaw(yaw) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

function createBody(world, spawn) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x, RICKSHAW.halfHeight, spawn.z)
      .setRotation(rotationFromYaw(spawn.yaw))
      .enabledRotations(false, true, false)
      .setCanSleep(false)
  );
  // Zero friction because grip is simulated below, not by the box dragging on the road.
  const collider = RAPIER.ColliderDesc.cuboid(
    RICKSHAW.halfWidth,
    RICKSHAW.halfHeight,
    RICKSHAW.halfLength
  )
    .setFriction(0)
    .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
  world.createCollider(collider, body);
  return body;
}

function nextSpeed(speed, throttle, dt) {
  if (throttle === 0) return moveTowards(speed, 0, RICKSHAW.coasting * dt);

  const isBraking = speed * throttle < 0;
  if (isBraking) return moveTowards(speed, 0, RICKSHAW.braking * dt);

  const topSpeed = throttle > 0 ? RICKSHAW.maxSpeed : -RICKSHAW.maxReverseSpeed;
  return moveTowards(speed, topSpeed, RICKSHAW.acceleration * dt);
}

function turnRate(speed, steer) {
  const speedRatio = clamp(Math.abs(speed) / RICKSHAW.maxSpeed, 0, 1);
  const steerAngle =
    steer * lerp(RICKSHAW.steerAngleSlow, RICKSHAW.steerAngleFast, speedRatio);
  return (speed / RICKSHAW.wheelbase) * Math.tan(steerAngle);
}

function tiltFromCornering(corneringForce) {
  const excess = Math.max(0, Math.abs(corneringForce) - RICKSHAW.tiltThreshold);
  return (
    Math.sign(corneringForce) * Math.min(RICKSHAW.maxTilt, excess * RICKSHAW.tiltGain)
  );
}

// The physics body only turns left and right. Tilt is a separate spring, which keeps
// two-wheel driving controllable.
// Forward is -Z at yaw 0. Positive steer is left; positive tilt leans right.
export function createDriving(world, spawn = ORIGIN) {
  const body = createBody(world, spawn);
  let steer = 0;
  let tilt = 0;
  let tiltVelocity = 0;

  function getYaw() {
    const rotation = body.rotation();
    return 2 * Math.atan2(rotation.y, rotation.w);
  }

  // Splits the body's real velocity, so speed lost in a collision is respected.
  function getMotion() {
    const yaw = getYaw();
    const velocity = body.linvel();
    const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    return {
      forward,
      right,
      speed: velocity.x * forward.x + velocity.z * forward.z,
      slip: velocity.x * right.x + velocity.z * right.z,
      vertical: velocity.y
    };
  }

  function respawnIfFallen() {
    if (body.translation().y >= FALL_LIMIT) return;
    body.setTranslation({ x: spawn.x, y: RICKSHAW.halfHeight, z: spawn.z }, true);
    body.setRotation(rotationFromYaw(spawn.yaw), true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  function updateTilt(corneringForce, dt) {
    const pull = (tiltFromCornering(corneringForce) - tilt) * RICKSHAW.tiltStiffness;
    tiltVelocity += (pull - tiltVelocity * RICKSHAW.tiltDamping) * dt;
    tilt += tiltVelocity * dt;
  }

  // Call once per physics step, before world.step().
  function update(input, dt) {
    respawnIfFallen();

    const { forward, right, vertical, ...motion } = getMotion();
    const speed = nextSpeed(motion.speed, input.throttle, dt);
    const slip = motion.slip * (1 - smoothingFactor(RICKSHAW.grip, dt));
    steer = lerp(steer, input.steer, smoothingFactor(RICKSHAW.steerResponse, dt));
    const yawRate = turnRate(speed, steer);

    body.setLinvel(
      {
        x: forward.x * speed + right.x * slip,
        y: vertical,
        z: forward.z * speed + right.z * slip
      },
      true
    );
    body.setAngvel({ x: 0, y: yawRate, z: 0 }, true);
    updateTilt(speed * yawRate, dt);
  }

  // Touching a vehicle: slides out of it, stops driving into it, and gets no more than a small
  // knock from it. `away` is { x, z, depth } from getPushOut, and `vehicleSpeed` is how fast the
  // vehicle comes in that direction.
  function leanAway(away, vehicleSpeed, dt) {
    const { x, y, z } = body.translation();
    const slide = Math.min(away.depth, RICKSHAW.slideOutSpeed * dt);
    body.setTranslation({ x: x + away.x * slide, y, z: z + away.z * slide }, true);

    const velocity = body.linvel();
    const speedAway = velocity.x * away.x + velocity.z * away.z;
    const missing = clamp(vehicleSpeed, 0, RICKSHAW.maxKnock) - speedAway;
    if (missing <= 0) return;
    body.setLinvel(
      {
        x: velocity.x + away.x * missing,
        y: velocity.y,
        z: velocity.z + away.z * missing
      },
      true
    );
  }

  // Hitting something soft, such as a person, slows it down without stopping it dead.
  function loseSpeed(shareLeft) {
    const { x, y, z } = body.linvel();
    body.setLinvel({ x: x * shareLeft, y, z: z * shareLeft }, true);
  }

  function getState() {
    const { x, y, z } = body.translation();
    return {
      x,
      y: y - RICKSHAW.halfHeight,
      z,
      yaw: getYaw(),
      speed: getMotion().speed,
      steer,
      tilt
    };
  }

  return { update, leanAway, loseSpeed, getState };
}
