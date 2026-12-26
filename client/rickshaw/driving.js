import RAPIER from '@dimforge/rapier3d-compat';
import { RICKSHAW as R } from '../../shared/config.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const approach = (value, target, step) =>
  value + clamp(target - value, -step, step);

// Forward is -Z at yaw 0. Positive steer is left; positive tilt leans right.
export function createDriving(world) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, R.halfHeight, 0)
      .enabledRotations(false, true, false)
      .setCanSleep(false)
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(R.halfWidth, R.halfHeight, R.halfLength)
      .setFriction(0)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
    body
  );

  let steer = 0;
  let tilt = 0;
  let tiltVelocity = 0;

  function getYaw() {
    const q = body.rotation();
    return 2 * Math.atan2(q.y, q.w);
  }

  function getSpeed() {
    const yaw = getYaw();
    const v = body.linvel();
    return -v.x * Math.sin(yaw) - v.z * Math.cos(yaw);
  }

  function nextSpeed(speed, throttle, dt) {
    if (throttle === 0) return approach(speed, 0, R.coasting * dt);
    if (speed * throttle < 0) return approach(speed, 0, R.braking * dt);
    const target = throttle > 0 ? R.maxSpeed : -R.maxReverseSpeed;
    return approach(speed, target, R.acceleration * dt);
  }

  // Call once per physics step, before world.step().
  function update(input, dt) {
    if (body.translation().y < -5) {
      body.setTranslation({ x: 0, y: R.halfHeight, z: 0 }, true);
      body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }

    const yaw = getYaw();
    const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const velocity = body.linvel();
    const speed = nextSpeed(getSpeed(), input.throttle, dt);
    const slip =
      (velocity.x * right.x + velocity.z * right.z) * Math.exp(-R.grip * dt);

    steer += (input.steer - steer) * (1 - Math.exp(-R.steerResponse * dt));
    const speedRatio = clamp(Math.abs(speed) / R.maxSpeed, 0, 1);
    const steerAngle =
      steer * (R.steerAngleSlow + (R.steerAngleFast - R.steerAngleSlow) * speedRatio);
    const yawRate = (speed / R.wheelbase) * Math.tan(steerAngle);

    body.setLinvel(
      {
        x: forward.x * speed + right.x * slip,
        y: velocity.y,
        z: forward.z * speed + right.z * slip
      },
      true
    );
    body.setAngvel({ x: 0, y: yawRate, z: 0 }, true);

    const corneringForce = speed * yawRate;
    const excess = Math.max(0, Math.abs(corneringForce) - R.tiltThreshold);
    const targetTilt =
      Math.sign(corneringForce) * Math.min(R.maxTilt, excess * R.tiltGain);
    tiltVelocity +=
      ((targetTilt - tilt) * R.tiltStiffness - tiltVelocity * R.tiltDamping) * dt;
    tilt += tiltVelocity * dt;
  }

  function getState() {
    const { x, y, z } = body.translation();
    return { x, y: y - R.halfHeight, z, yaw: getYaw(), speed: getSpeed(), steer, tilt };
  }

  return { update, getState };
}
