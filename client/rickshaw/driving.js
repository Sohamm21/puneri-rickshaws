import RAPIER from '@dimforge/rapier3d-compat';
import { RICKSHAW } from '../../shared/config.js';
import { clamp, lerp, moveTowards, smoothingFactor } from '../../shared/math.js';
import { createTilt, getSidewaysAcceleration } from './tilt.js';

const ORIGIN = { x: 0, z: 0, yaw: 0 };

function rotationFromYaw(yaw) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

// How far the shaped body floats above the road. The skid below it carries the weight.
const CLEARANCE = 0.1;

// A box with its corners cut off, more at the nose, so it slides past things instead of catching
// on them.
function createBodyShape() {
  const { halfWidth, halfHeight, halfLength, noseCut, tailCut } = RICKSHAW;
  const outline = [
    [halfWidth - noseCut.across, -halfLength],
    [halfWidth, -halfLength + noseCut.along],
    [halfWidth, halfLength - tailCut],
    [halfWidth - tailCut, halfLength]
  ];
  const corners = outline.flatMap(([x, z]) =>
    [-1, 1].flatMap((side) => [
      ...[side * x, -halfHeight + CLEARANCE, z],
      ...[side * x, halfHeight, z]
    ])
  );
  return RAPIER.ColliderDesc.convexHull(new Float32Array(corners)).setMass(0);
}

// A narrow box that stands on the road. The physics engine slides a plain box over the ground
// exactly straight, but lets the shaped body drift to one side.
function createSkidShape() {
  const { halfWidth, halfHeight, halfLength, noseCut } = RICKSHAW;
  return RAPIER.ColliderDesc.cuboid(
    halfWidth - noseCut.across,
    halfHeight,
    halfLength - noseCut.across
  ).setMass(RICKSHAW.mass);
}

// The rickshaw as something solid. `bodywork` is the collider with its real outline.
function createBody(world, spawn) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x, RICKSHAW.halfHeight, spawn.z)
      .setRotation(rotationFromYaw(spawn.yaw))
      .enabledRotations(false, true, false)
      // Or it would climb onto the scooters it knocks over.
      .enabledTranslations(true, false, true)
      .setCanSleep(false)
  );
  const [bodywork] = [createBodyShape(), createSkidShape()].map((shape) => {
    // Zero friction because grip is simulated below, not by the box dragging on the road.
    shape.setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    return world.createCollider(shape, body);
  });
  return { body, bodywork };
}

// Speed after one step. The brake wins over the throttle and never reverses.
function nextSpeed(speed, { throttle, brake = 0 }, dt) {
  if (brake) return moveTowards(speed, 0, RICKSHAW.braking * dt);
  if (throttle === 0) return moveTowards(speed, 0, RICKSHAW.coasting * dt);

  const isBraking = speed * throttle < 0;
  if (isBraking) return moveTowards(speed, 0, RICKSHAW.braking * dt);

  const topSpeed = throttle > 0 ? RICKSHAW.maxSpeed : -RICKSHAW.maxReverseSpeed;
  return moveTowards(speed, topSpeed, RICKSHAW.acceleration * dt);
}

// Speed the engine keeps pushing with while something holds the rickshaw back. Without it, the
// speed would start from zero every step, too little to scrape along a wall or steer away from it.
// It builds up like normal driving, so nothing changes on an open road.
function nextPush(push, { throttle, brake = 0 }, dt) {
  if (brake || throttle === 0 || push * throttle < 0) return 0;
  return moveTowards(push, throttle * RICKSHAW.pushSpeed, RICKSHAW.acceleration * dt);
}

function turnRate(speed, steer) {
  const speedRatio = clamp(Math.abs(speed) / RICKSHAW.maxSpeed, 0, 1);
  const steerAngle =
    steer * lerp(RICKSHAW.steerAngleSlow, RICKSHAW.steerAngleFast, speedRatio);
  return (speed / RICKSHAW.wheelbase) * Math.tan(steerAngle);
}

// The physics body only turns left and right. Going up on two wheels is worked out by tilt.js, and
// does not change where it drives.
// Forward is -Z at yaw 0. Positive steer is left; positive tilt leans right.
export function createDriving(world, spawn = ORIGIN) {
  const { body, bodywork } = createBody(world, spawn);
  let push = 0;
  let steer = 0;
  const tilt = createTilt();
  // Extra turning after a wheel hit something, in radians a second.
  let knockedTurn = 0;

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

  // Puts the rickshaw at { x, z, yaw }, standing still.
  function placeAt({ x, z, yaw }) {
    body.setTranslation({ x, y: RICKSHAW.halfHeight, z }, true);
    body.setRotation(rotationFromYaw(yaw), true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    push = 0;
    steer = 0;
    tilt.reset();
    knockedTurn = 0;
  }

  // Puts the rickshaw back where it started.
  function returnToStart() {
    placeAt(spawn);
  }

  // Call once per physics step, before world.step().
  function update(input, dt) {
    const { forward, right, vertical, ...motion } = getMotion();
    let speed = nextSpeed(motion.speed, input, dt);
    push = nextPush(push, input, dt);
    // Still rolling the other way means braking, which the push must not cut short.
    const isHeldBack = speed * push >= 0 && Math.abs(speed) < Math.abs(push);
    if (isHeldBack) speed = push;
    const slip = motion.slip * (1 - smoothingFactor(RICKSHAW.grip, dt));
    steer = lerp(steer, input.steer, smoothingFactor(RICKSHAW.steerResponse, dt));
    knockedTurn = lerp(knockedTurn, 0, smoothingFactor(RICKSHAW.turnRecovery, dt));
    const steeredTurn = turnRate(speed, steer);
    const yawRate = steeredTurn + knockedTurn;

    body.setLinvel(
      {
        x: forward.x * speed + right.x * slip,
        y: vertical,
        z: forward.z * speed + right.z * slip
      },
      true
    );
    body.setAngvel({ x: 0, y: yawRate, z: 0 }, true);
    // Knocks make it skid round, which does not throw it over.
    tilt.update(getSidewaysAcceleration(speed, steeredTurn), dt);
  }

  // Touching a vehicle: slides out of it, stops driving into it, and gets no more than a small
  // knock from it. `away` is { x, z, depth } from getPushOut, and `vehicleSpeed` is how fast the
  // vehicle comes in that direction, or below 0 to let the rickshaw keep up with one driving off.
  function leanAway(away, vehicleSpeed, dt) {
    const { x, y, z } = body.translation();
    const slide = Math.min(away.depth, RICKSHAW.slideOutSpeed * dt);
    body.setTranslation({ x: x + away.x * slide, y, z: z + away.z * slide }, true);

    const velocity = body.linvel();
    const speedAway = velocity.x * away.x + velocity.z * away.z;
    const missing = Math.min(vehicleSpeed, RICKSHAW.maxKnock) - speedAway;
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

  // An accident changes its velocity by `push` ({ x, z }) and turns it, as judged by impact.js.
  function takeHit({ push, turn }) {
    const { x, y, z } = body.linvel();
    body.setLinvel({ x: x + push.x, y, z: z + push.z }, true);
    knockedTurn += turn;
  }

  // Where the bodywork touches or almost touches another collider, up to `reach` metres away. `away`
  // { x, z } leads out of it, and `distance` is below 0 if they overlap. Null if there is nothing.
  function getTouch(collider, reach) {
    const contact = bodywork.contactCollider(collider, reach);
    if (!contact) return null;
    const { x, z } = contact.normal1;
    const length = Math.hypot(x, z) || 1;
    return { away: { x: -x / length, z: -z / length }, distance: contact.distance };
  }

  // Goes on at the same speed for a part of a step, up to what it is about to hit.
  function rollOn(time) {
    const { x, y, z } = body.translation();
    const velocity = body.linvel();
    body.setTranslation({ x: x + velocity.x * time, y, z: z + velocity.z * time }, true);
  }

  // Over the ground, in metres a second.
  function getVelocity() {
    const { x, z } = body.linvel();
    return { x, z };
  }

  // Hitting something soft, such as a person, slows it down without stopping it dead.
  function loseSpeed(shareLeft) {
    const { x, y, z } = body.linvel();
    body.setLinvel({ x: x * shareLeft, y, z: z * shareLeft }, true);
  }

  // A wheel hit something in the road, as told by suspension.js.
  function hitBump({ speedLost, turn }) {
    loseSpeed(1 - speedLost);
    knockedTurn += turn;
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
      tilt: tilt.get()
    };
  }

  return {
    update,
    placeAt,
    returnToStart,
    leanAway,
    takeHit,
    loseSpeed,
    hitBump,
    getState,
    getVelocity,
    getTouch,
    rollOn
  };
}
