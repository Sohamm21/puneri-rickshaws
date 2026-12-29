import RAPIER from '@dimforge/rapier3d-compat';
import { RICKSHAW } from '../../shared/config.js';
import { clamp, lerp, moveTowards, smoothingFactor } from '../../shared/math.js';
import { createLean } from '../bike/lean.js';
import { createDrift } from './drift.js';
import { createTilt, getSidewaysAcceleration } from './tilt.js';

const ORIGIN = { x: 0, z: 0, yaw: 0 };

function rotationFromYaw(yaw) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

// How far the shaped body floats above the road. The skid below it carries the weight.
const CLEARANCE = 0.1;

// A box with its corners cut off, more at the nose, so it slides past things instead of catching
// on them.
function createBodyShape(vehicle) {
  const { halfWidth, halfHeight, halfLength, noseCut, tailCut } = vehicle;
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
function createSkidShape(vehicle) {
  const { halfWidth, halfHeight, halfLength, noseCut } = vehicle;
  return RAPIER.ColliderDesc.cuboid(
    halfWidth - noseCut.across,
    halfHeight,
    halfLength - noseCut.across
  ).setMass(vehicle.mass);
}

// The vehicle as something solid. `bodywork` is the collider with its real outline.
function createBody(world, spawn, vehicle) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x, vehicle.halfHeight, spawn.z)
      .setRotation(rotationFromYaw(spawn.yaw))
      .enabledRotations(false, true, false)
      // Or it would climb onto the scooters it knocks over.
      .enabledTranslations(true, false, true)
      .setCanSleep(false)
  );
  const [bodywork] = [createBodyShape(vehicle), createSkidShape(vehicle)].map((shape) => {
    // Zero friction because grip is simulated below, not by the box dragging on the road.
    shape.setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    return world.createCollider(shape, body);
  });
  return { body, bodywork };
}

// How far it leans to the side while driving: a rickshaw goes up on two wheels when a turn throws
// it outwards, and a bike leans into the turn.
function createBalance(vehicle) {
  if (vehicle.lean) return createLean(vehicle.lean);
  const { update, ...tilt } = createTilt(vehicle.loads);
  return {
    ...tilt,
    update: (speed, turn, dt) => update(getSidewaysAcceleration(speed, turn), dt)
  };
}

// Speed after one step. The handbrake, from 0 to 1, wins over the throttle and never reverses.
function nextSpeed(speed, { throttle, brake = 0 }, vehicle, dt) {
  if (brake) return moveTowards(speed, 0, brake * vehicle.drift.handbraking * dt);
  if (throttle === 0) return moveTowards(speed, 0, vehicle.coasting * dt);

  const isBraking = speed * throttle < 0;
  if (isBraking) return moveTowards(speed, 0, vehicle.braking * dt);

  const topSpeed = throttle > 0 ? vehicle.maxSpeed : -vehicle.maxReverseSpeed;
  const { acceleration, topPull = 1 } = vehicle;
  const pull = lerp(1, topPull, clamp(speed / vehicle.maxSpeed, 0, 1));
  return moveTowards(speed, topSpeed, acceleration * pull * dt);
}

// Speed the engine keeps pushing with while something holds the rickshaw back. Without it, the
// speed would start from zero every step, too little to scrape along a wall or steer away from it.
// It builds up like normal driving, so nothing changes on an open road.
function nextPush(push, { throttle, brake = 0 }, vehicle, dt) {
  if (brake || throttle === 0 || push * throttle < 0) return 0;
  const { pushSpeed, maxReverseSpeed, acceleration } = vehicle;
  const fastest = throttle > 0 ? pushSpeed : Math.min(pushSpeed, maxReverseSpeed);
  return moveTowards(push, throttle * fastest, acceleration * dt);
}

// How far the front wheel turns at full steer, in radians. A bike can only turn as hard as it leans, so
// at speed that is hardly anything.
export function getSteerAngle(speed, vehicle) {
  if (vehicle.hardestTurn) {
    const angle = Math.atan(
      (vehicle.hardestTurn * vehicle.wheelbase) / (speed ** 2 || 1)
    );
    return Math.min(vehicle.steerAngleSlow, angle);
  }
  const speedRatio = clamp(Math.abs(speed) / vehicle.maxSpeed, 0, 1);
  return lerp(vehicle.steerAngleSlow, vehicle.steerAngleFast, speedRatio);
}

// How fast the handlebar turns it at this speed, in radians a second.
function turnRate(speed, steer, vehicle) {
  return (speed / vehicle.wheelbase) * Math.tan(steer * getSteerAngle(speed, vehicle));
}

// The physics body only turns left and right. Going up on two wheels is worked out by tilt.js, and
// does not change where it drives.
// Forward is -Z at yaw 0. Positive steer is left; positive tilt leans right.
// `firstVehicle` has the numbers of what is driven: RICKSHAW or BIKE.
export function createDriving(world, spawn = ORIGIN, firstVehicle = RICKSHAW) {
  let vehicle = firstVehicle;
  let { body, bodywork } = createBody(world, spawn, vehicle);
  // The fastest that it can go now, for limitSpeed.
  let topSpeed = Infinity;
  let push = 0;
  let steer = 0;
  // Where the steering is going. A bike leans for this turn before it makes it.
  let wantedSteer = 0;
  let tilt = createBalance(vehicle);
  let drift = createDrift(vehicle);
  // Extra turning after a wheel hit something, in radians a second.
  let knockedTurn = 0;
  // The velocity that it was last given here, before the physics engine changed it.
  let givenVelocity = { x: 0, y: 0, z: 0 };
  // While something holds it back: which way the engine pushes, and by how much more than it moved.
  let heldPush = { x: 0, z: 0 };

  // Every change of its velocity goes through here, for getStruck.
  function setVelocity(velocity) {
    givenVelocity = velocity;
    heldPush = { x: 0, z: 0 };
    body.setLinvel(velocity, true);
  }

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
    body.setTranslation({ x, y: vehicle.halfHeight, z }, true);
    body.setRotation(rotationFromYaw(yaw), true);
    setVelocity({ x: 0, y: 0, z: 0 });
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    push = 0;
    steer = 0;
    wantedSteer = 0;
    tilt.reset();
    drift.reset();
    knockedTurn = 0;
  }

  // Gets off, and onto something else with other numbers. It stands still at the start.
  function changeVehicle(newVehicle) {
    if (newVehicle === vehicle) return;
    world.removeRigidBody(body);
    vehicle = newVehicle;
    ({ body, bodywork } = createBody(world, spawn, vehicle));
    tilt = createBalance(vehicle);
    drift = createDrift(vehicle);
    placeAt(spawn);
  }

  // Puts the rickshaw back where it started.
  function returnToStart() {
    placeAt(spawn);
  }

  // Lying on its side, it slides on the way it was going and spins, whatever way it points.
  function slide(dt) {
    const { slowing, spinSlowing } = vehicle.fall.sliding;
    const { x, y, z } = body.linvel();
    const speed = Math.hypot(x, z);
    const left = moveTowards(speed, 0, slowing * dt) / (speed || 1);
    push = 0;
    steer = 0;
    wantedSteer = 0;
    drift.reset();
    knockedTurn = lerp(knockedTurn, 0, smoothingFactor(spinSlowing, dt));
    setVelocity({ x: x * left, y, z: z * left });
    // It stops spinning when it stops sliding.
    body.setAngvel({ x: 0, y: knockedTurn * clamp(speed / 2, 0, 1), z: 0 }, true);
    tilt.update(0, 0, dt);
  }

  // Starts it spinning as it goes over to `side`, 1 for its right.
  function spinOut(side) {
    const { spin, mostSpin } = vehicle.fall.sliding;
    knockedTurn = -side * Math.min(mostSpin, Math.abs(getMotion().speed) * spin);
  }

  // Call once per physics step, before world.step(). `input` has `isSliding` for a bike that fell.
  function update(input, dt) {
    if (input.isSliding) {
      slide(dt);
      return;
    }
    const { forward, right, vertical, ...motion } = getMotion();
    const engine =
      topSpeed < vehicle.maxSpeed ? { ...vehicle, maxSpeed: topSpeed } : vehicle;
    // With the steering turned, the handbrake is for a drift and does not stop it.
    const driftShare = drift.getDriftShare(motion.speed, steer);
    let speed = lerp(
      nextSpeed(motion.speed, input, engine, dt),
      nextSpeed(motion.speed, { throttle: input.throttle }, engine, dt),
      driftShare
    );
    push = nextPush(push, input, vehicle, dt);
    // Still rolling the other way means braking, which the push must not cut short.
    const isHeldBack = speed * push >= 0 && Math.abs(speed) < Math.abs(push);
    if (isHeldBack) speed = push;
    const slip = motion.slip * (1 - smoothingFactor(vehicle.grip, dt));
    wantedSteer = lerp(
      wantedSteer,
      input.steer,
      smoothingFactor(vehicle.steerResponse, dt)
    );
    steer = vehicle.turnResponse
      ? lerp(steer, wantedSteer, smoothingFactor(vehicle.turnResponse, dt))
      : wantedSteer;
    knockedTurn = lerp(knockedTurn, 0, smoothingFactor(vehicle.turnRecovery, dt));
    const steeredTurn = turnRate(speed, steer, vehicle);
    const moved = drift.update(
      motion,
      { speed, slip, yawRate: steeredTurn },
      { steer, brake: input.brake ?? 0, throttle: input.throttle },
      dt
    );

    setVelocity({
      x: forward.x * moved.speed + right.x * moved.slip,
      y: vertical,
      z: forward.z * moved.speed + right.z * moved.slip
    });
    if (isHeldBack) {
      const extra = push - motion.speed;
      heldPush = { x: forward.x * extra, z: forward.z * extra };
    }
    body.setAngvel({ x: 0, y: moved.yawRate + knockedTurn, z: 0 }, true);
    // Knocks make it skid round, which does not throw it over.
    const turn = turnRate(speed, wantedSteer, vehicle);
    tilt.update(speed, drift.getHeldTurn(speed, turn), dt);
    if (vehicle.lean) drift.updateLean(tilt.get(), dt);
  }

  // Touching a vehicle: slides out of it, stops driving into it, and gets no more than a small
  // knock from it. `away` is { x, z, depth } from getPushOut, and `vehicleSpeed` is how fast the
  // vehicle comes in that direction, or below 0 to let the rickshaw keep up with one driving off.
  function leanAway(away, vehicleSpeed, dt) {
    const { x, y, z } = body.translation();
    const slide = Math.min(away.depth, vehicle.slideOutSpeed * dt);
    body.setTranslation({ x: x + away.x * slide, y, z: z + away.z * slide }, true);

    const velocity = body.linvel();
    const speedAway = velocity.x * away.x + velocity.z * away.z;
    const missing = Math.min(vehicleSpeed, vehicle.maxKnock) - speedAway;
    if (missing <= 0) return;
    setVelocity({
      x: velocity.x + away.x * missing,
      y: velocity.y,
      z: velocity.z + away.z * missing
    });
  }

  // An accident changes its velocity by `push` ({ x, z }) and turns it, as judged by impact.js.
  function takeHit({ push, turn }) {
    const { x, y, z } = body.linvel();
    setVelocity({ x: x + push.x, y, z: z + push.z });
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

  // How many of `reach` metres from `place` { x, y, z } towards `direction` { x, z } are free of
  // other solid things.
  function getFreeWay({ x, y, z }, direction, reach) {
    const ray = new RAPIER.Ray({ x, y, z }, { x: direction.x, y: 0, z: direction.z });
    const hit = world.castRay(ray, reach, true, undefined, undefined, undefined, body);
    return hit ? hit.timeOfImpact : reach;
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

  // How hard walls, parked scooters and other solid things hit it in the last step, as the change of its
  // velocity { x, z } in metres a second, with `isSolid` for bikeFall.js. Call right after world.step(). Two things are no hit: an engine
  // that pushes against a wall without getting anywhere, and what the physics engine adds to part two
  // bodies that overlap. Nothing that stands still can change more than the speed towards it.
  function getStruck() {
    const { x, z } = body.linvel();
    const struck = { x: x - givenVelocity.x, z: z - givenVelocity.z };
    const change = Math.hypot(struck.x, struck.z);
    if (change === 0) return { ...struck, isSolid: true };
    const getSpeedInto = (velocity) =>
      -(velocity.x * struck.x + velocity.z * struck.z) / change;
    const closing = getSpeedInto(givenVelocity) - Math.max(0, getSpeedInto(heldPush));
    const share = clamp(closing / change, 0, 1);
    return { x: struck.x * share, z: struck.z * share, isSolid: true };
  }

  // Hitting something soft, such as a person, slows it down without stopping it dead.
  function loseSpeed(shareLeft) {
    const { x, y, z } = body.linvel();
    setVelocity({ x: x * shareLeft, y, z: z * shareLeft });
  }

  // Keeps the engine from going faster than this, in metres a second. Infinity lets it go as fast as it can.
  function limitSpeed(fastest) {
    topSpeed = fastest;
  }

  // A wheel hit something in the road, as told by suspension.js.
  function hitBump({ speedLost, turn }) {
    loseSpeed(1 - speedLost);
    knockedTurn += turn;
  }

  // What decides how far it is thrown in an accident, for impact.js.
  const getWeight = () => ({
    mass: vehicle.mass,
    maxKnock: vehicle.maxKnock,
    isTwoWheeler: vehicle.rearWheelX === 0
  });

  // Where it is and how it moves, with the ground that it covers. `slip` is how fast it goes to its
  // right, and `skid` how hard the rear tyres slide over the road, from 0 to 1.
  function getState() {
    const { x, y, z } = body.translation();
    const { speed, slip } = getMotion();
    // The bar of a bike is drawn as a share of this angle.
    const fullAngle = vehicle.lean ? getSteerAngle(speed, vehicle) : undefined;
    return {
      x,
      y: y - vehicle.halfHeight,
      z,
      yaw: getYaw(),
      speed,
      slip,
      skid: drift.getSkid(),
      steer: drift.getShownSteer(steer, fullAngle),
      tilt: vehicle.lean ? drift.getShownLean(tilt.get()) : tilt.get(),
      halfWidth: vehicle.halfWidth,
      halfLength: vehicle.halfLength
    };
  }

  return {
    update,
    placeAt,
    changeVehicle,
    returnToStart,
    leanAway,
    takeHit,
    loseSpeed,
    limitSpeed,
    hitBump,
    getState,
    getWeight,
    getVelocity,
    getStruck,
    getTouch,
    rollOn,
    spinOut,
    getFreeWay
  };
}
