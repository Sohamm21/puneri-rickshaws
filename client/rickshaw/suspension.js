import { ACCIDENT, PHYSICS, RICKSHAW } from '../../shared/config.js';
import { clamp, lerp } from '../../shared/math.js';
import { getDirections } from '../../shared/traffic/impact.js';
import { interpolateState } from './interpolateState.js';

// A fast wheel crosses the edge of a hole well within one physics step, so each is split up.
const PARTS_PER_STEP = 4;
// How far to each side of the front wheel is checked for which way a hole pulls it.
const PULL_REACH = 0.15;
// How far to each side the edge of a hole is looked for, and in what steps.
const EDGE_REACH = 1.6;
const EDGE_STEP = 0.1;

// Where each wheel is, and its share of the weight. A bike has a single rear wheel.
function placeWheels({ wheelbase, rearWheelX }) {
  const back = wheelbase / 2;
  const front = { right: 0, back: -back, share: 0.5 };
  if (rearWheelX === 0) return { front, rear: { right: 0, back, share: 0.5 } };
  return {
    front,
    rearLeft: { right: -rearWheelX, back, share: 0.25 },
    rearRight: { right: rearWheelX, back, share: 0.25 }
  };
}

// Height of someone lying at { x, z }, stretched out along `direction`, below a point.
function getBodyHeight(bump, { x, z, direction }, pointX, pointZ) {
  const dx = pointX - x;
  const dz = pointZ - z;
  const along = clamp(
    dx * direction.x + dz * direction.z,
    -bump.bodyHalfLength,
    bump.bodyHalfLength
  );
  const away = Math.hypot(dx - direction.x * along, dz - direction.z * along);
  return bump.bodyHeight * Math.sqrt(Math.max(0, 1 - (away / bump.bodyReach) ** 2));
}

// Height of a bike lying on the ground { x, z, yaw, halfWidth, halfLength }, below a point. Between the handlebar, the
// engine and the tail a wheel sinks in a little.
function getBikeHeight({ height, edge, dip }, footprint, pointX, pointZ) {
  const { forward, right } = getDirections(footprint.yaw);
  const dx = pointX - footprint.x;
  const dz = pointZ - footprint.z;
  const along = dx * forward.x + dz * forward.z;
  const across = dx * right.x + dz * right.z;
  const { halfWidth, halfLength } = footprint;
  const inside = Math.min(halfWidth - Math.abs(across), halfLength - Math.abs(along));
  if (inside <= 0) return 0;
  const climbed = Math.sqrt(1 - (1 - Math.min(1, inside / edge)) ** 2);
  const sunk = dip * Math.sin((along / halfLength) * Math.PI) ** 2;
  return height * climbed * (1 - sunk);
}

// The place in the world of a point on the rickshaw.
function placePoint({ x, z, yaw }, right, back) {
  return {
    x: x + Math.cos(yaw) * right + Math.sin(yaw) * back,
    z: z - Math.sin(yaw) * right + Math.cos(yaw) * back
  };
}

// Where the wheel called `name` touches the road, for a driving state.
export function getWheelPlace(state, name, vehicle = RICKSHAW) {
  const { right, back } = placeWheels(vehicle)[name];
  return placePoint(state, right, back);
}

const createWheel = () => ({
  height: 0,
  fall: 0,
  hasStruck: false,
  isOnBody: false,
  isOnBike: false,
  breaker: 0,
  climb: 0
});
const createRest = () => ({ height: 0, pitch: 0, roll: 0 });

// The springs and dampers between the wheels and the body. The physics engine keeps the
// rickshaw flat on the ground, and this works out how it bounces, dives and rocks on top of that.
// `getHoleDepth` says how deep a pothole is at x, z, and `getBreakerHeight` how high a speed breaker. `onHit` is called when a wheel strikes the far
// edge of one or climbs over somebody, with { hardness, speedLost, turn, wheel, side }: how hard it is
// from 0 to 1, the share of its speed that it loses, how fast it is thrown to the left, in radians a
// second, the name of the wheel, and which side of the hole that hit, from -1 for right to 1 for left.
// Only a hole also has `isPothole`, only a speed breaker `isBreaker`, and only a bike that lies on the road `isBike`. `vehicle` has the
// numbers of what is driven: RICKSHAW or BIKE.
export function createSuspension(
  { getHoleDepth = () => 0, getBreakerHeight = () => 0, onHit = () => {} } = {},
  vehicle = RICKSHAW
) {
  const { suspension: SPRINGS, bump: BUMP } = vehicle;
  const WHEELS = placeWheels(vehicle);
  let body;
  let velocity;
  let wheels;
  let lastState;
  let lastYawRate;
  // How fast the rickshaw is going over on two wheels, in radians a second.
  let lastTiltRate;
  let pose;
  let previousPose;

  // How high the body is above one of its wheels, compared with standing still.
  function getCorner({ right, back }, { height, pitch, roll }) {
    return height - back * pitch + right * roll;
  }

  function getPose() {
    const travel = Object.entries(WHEELS).map(([name, wheel]) => [
      name,
      wheels[name].height - getCorner(wheel, body)
    ]);
    return {
      lift: body.height,
      pitch: body.pitch,
      roll: body.roll,
      wheels: Object.fromEntries(travel)
    };
  }

  // Lets the rickshaw stand still on level ground, for a new game.
  function reset() {
    body = createRest();
    velocity = createRest();
    wheels = Object.fromEntries(Object.keys(WHEELS).map((name) => [name, createWheel()]));
    lastState = null;
    lastYawRate = 0;
    lastTiltRate = 0;
    pose = getPose();
    previousPose = pose;
  }

  // Pushes the body up at one wheel. `push` is a change of speed, in metres a second.
  function pushCorner({ right, back }, push) {
    velocity.height += push;
    velocity.pitch -= (push * back) / SPRINGS.pitchRadius ** 2;
    velocity.roll += (push * right) / SPRINGS.rollRadius ** 2;
  }

  // Which way a hole pulls the rickshaw, from -1 for right to 1 for left. A back wheel drags its
  // own side back, and the front wheel is steered to the deeper side.
  function getPull({ right, back }, state) {
    if (right !== 0) return -Math.sign(right) * SPRINGS.rearPull;
    const depthAt = (side) => {
      const { x, z } = placePoint(state, right + side * PULL_REACH, back);
      return getHoleDepth(x, z);
    };
    const share = back > 0 ? SPRINGS.rearPull : 1;
    return Math.sign(depthAt(-1) - depthAt(1)) * share;
  }

  // Which side of a hole a wheel is on, from -1 at its right edge to 1 at its left edge.
  function getHoleSide({ right, back }, state) {
    const roomTo = (side) => {
      let room = 0;
      while (room < EDGE_REACH) {
        const { x, z } = placePoint(state, right + side * (room + EDGE_STEP), back);
        if (getHoleDepth(x, z) === 0) break;
        room += EDGE_STEP;
      }
      return room;
    };
    const [toLeft, toRight] = [roomTo(-1), roomTo(1)];
    return (toRight - toLeft) / (toRight + toLeft || 1);
  }

  // The tyre runs into the far edge of a hole. The faster and deeper, the harder it is thrown up.
  function strikeEdge(name, depth, state) {
    const wheel = WHEELS[name];
    const hardness =
      clamp(depth / SPRINGS.deepHole, 0, 1) *
      clamp(Math.abs(state.speed) / vehicle.usualSpeed, 0, 1);
    const pull = getPull(wheel, state);
    pushCorner(wheel, hardness * SPRINGS.edgeKick * wheel.share);
    if (SPRINGS.balance) velocity.roll += hardness * SPRINGS.balance.wobble * (pull || 1);
    onHit({
      hardness,
      speedLost: hardness * SPRINGS.edgeSpeedLoss,
      turn: hardness * SPRINGS.edgeTurn * pull,
      wheel: name,
      side: getHoleSide(wheel, state),
      isPothole: true
    });
  }

  // Notes how fast a wheel climbs a speed breaker. At the top it is thrown up, the harder the
  // faster it came. It goes straight up, so nothing turns.
  function climbBreaker(name, breaker, isTouching, dt) {
    const wheel = WHEELS[name];
    const rolling = wheels[name];
    const before = rolling.breaker;
    rolling.breaker = breaker;
    if (breaker > before) {
      if (isTouching) rolling.climb = Math.max(rolling.climb, (breaker - before) / dt);
      return;
    }
    const { leastClimb, hardestClimb, fullHeight } = SPRINGS;
    const hardness =
      clamp((rolling.climb - leastClimb) / (hardestClimb - leastClimb), 0, 1) *
      clamp(before / fullHeight, 0, 1);
    rolling.climb = 0;
    if (hardness === 0) return;
    pushCorner(wheel, hardness * SPRINGS.breakerKick * wheel.share);
    onHit({
      hardness,
      speedLost: hardness ** 2 * SPRINGS.breakerSpeedLoss * wheel.share,
      turn: 0,
      wheel: name,
      side: 0,
      isBreaker: true
    });
  }

  // Tells once when a wheel gets onto something that lies on the road, with the numbers of what that does.
  function feelLying(name, key, isOn, { hardness, speedLost }, more) {
    const rolling = wheels[name];
    if (isOn && !rolling[key])
      onHit({ hardness, speedLost, turn: 0, wheel: name, side: 0, ...more });
    rolling[key] = isOn;
  }

  // Moves a wheel over the ground. It drops into holes, and hangs in the air when the body is
  // thrown up further than the springs can follow. Returns how fast it moves up.
  function rollWheel(name, state, { people, bikes }, dt) {
    const wheel = WHEELS[name];
    const rolling = wheels[name];
    const { x, z } = placePoint(state, wheel.right, wheel.back);
    const person = Math.max(
      0,
      ...people.map((lying) => getBodyHeight(BUMP, lying, x, z))
    );
    const bike = Math.max(
      0,
      ...bikes.map((lying) => getBikeHeight(BUMP.lyingBike, lying, x, z))
    );
    const breaker = getBreakerHeight(x, z);
    const ground = Math.max(person, bike, breaker) || 0 - getHoleDepth(x, z);
    const before = rolling.height;

    rolling.fall += SPRINGS.wheelDrop * dt;
    const dropped = before - rolling.fall * dt;
    const hanging = getCorner(wheel, body) - SPRINGS.droop;
    rolling.height = Math.max(dropped, hanging, ground);
    if (rolling.height > dropped) rolling.fall = 0;

    climbBreaker(name, breaker, rolling.height === ground, dt);

    const isClimbingOut = before < -SPRINGS.leastDrop && ground > before;
    if (isClimbingOut && !rolling.hasStruck) {
      strikeEdge(name, -before, state);
      rolling.hasStruck = true;
    }
    if (ground === 0) rolling.hasStruck = false;

    feelLying(name, 'isOnBody', person > BUMP.bodyHeight / 3, BUMP);
    feelLying(name, 'isOnBike', bike > BUMP.lyingBike.height / 3, BUMP.lyingBike, {
      isBike: true
    });
    return (rolling.height - before) / dt;
  }

  // Push of one wheel's spring and damper on the body, for each kilogram. A wheel can only pull the
  // body down with its share of the weight, because nothing holds it to the road.
  function getSpringPush(name, wheelSpeed) {
    const wheel = WHEELS[name];
    const squeezed = wheels[name].height - getCorner(wheel, body);
    const squeezing = wheelSpeed - getCorner(wheel, velocity);
    const beyondStop = Math.max(0, squeezed - SPRINGS.travel);
    const push =
      wheel.share * (squeezed * SPRINGS.stiffness + squeezing * SPRINGS.damping) +
      beyondStop * SPRINGS.stopStiffness;
    return clamp(push, wheel.share * PHYSICS.gravity, SPRINGS.hardestPush);
  }

  // Two wheels in one line cannot hold a bike upright, so its rider does, a little shakily.
  function steady(dt) {
    const { stiffness, damping } = SPRINGS.balance;
    velocity.roll -= (body.roll * stiffness + velocity.roll * damping) * dt;
  }

  // Share of the braking that still tips a vehicle forward. The rider of a bike eases the front brake
  // as the rear wheel gets light, so that it does not go over its front wheel.
  function getDiveShare(speeding) {
    if (!SPRINGS.balance || speeding >= 0) return 1;
    return clamp(1 - getCorner(WHEELS.rear, body) / SPRINGS.droop, 0, 1);
  }

  // A lying bike is so high that a fast wheel would throw the vehicle into the air or on its side. It gives way instead,
  // so the body only rises and turns as fast as BUMP.lyingBike lets it.
  function softenClimb() {
    if (!Object.values(wheels).some(({ isOnBike }) => isOnBike)) return;
    for (const [axis, most] of Object.entries(BUMP.lyingBike.fastest))
      velocity[axis] = clamp(velocity[axis], -most, most);
  }

  function moveBody(wheelSpeeds, { speeding, cornering }, dt) {
    for (const [name, wheel] of Object.entries(WHEELS)) {
      pushCorner(wheel, getSpringPush(name, wheelSpeeds[name]) * dt);
    }
    // Braking dips the nose, and in a bend the body leans outwards.
    const diving = speeding * getDiveShare(speeding) * SPRINGS.diveHeight;
    velocity.pitch += (diving / SPRINGS.pitchRadius ** 2) * dt;
    velocity.roll -= ((cornering * SPRINGS.leanHeight) / SPRINGS.rollRadius ** 2) * dt;
    if (SPRINGS.balance) steady(dt);
    softenClimb();
    for (const axis of Object.keys(body)) body[axis] += velocity[axis] * dt;
  }

  // An accident shoves the wheels from under the body, by metres a second `along` its nose and
  // `across` to its right.
  function jolt({ along, across }) {
    const { pitch, roll, hardest } = ACCIDENT.jolt;
    velocity.pitch += clamp(along * pitch, -hardest, hardest);
    velocity.roll += clamp(across * roll, -hardest, hardest);
  }

  // A wheel that was up in the air comes down, and the body above it sinks into its springs.
  function feelLanding(from, state, dt) {
    if (WHEELS.rearLeft && state.tilt === 0 && from.tilt !== 0) {
      const wheel = from.tilt > 0 ? WHEELS.rearLeft : WHEELS.rearRight;
      const speed = Math.abs(lastTiltRate) * vehicle.rearWheelX * 2;
      pushCorner(wheel, -speed * SPRINGS.landingShare);
    }
    lastTiltRate = (state.tilt - from.tilt) / dt;
  }

  // Call once per physics step with the new state. `lying` is everything that the wheels can climb: people as
  // { x, z, direction }, and bikes as { x, z, yaw, halfWidth, halfLength, isBike: true }.
  function update(state, lying, dt) {
    const onRoad = {
      people: lying.filter(({ isBike }) => !isBike),
      bikes: lying.filter(({ isBike }) => isBike)
    };
    const from = lastState ?? state;
    const speeding = clamp(
      (state.speed - from.speed) / dt,
      -vehicle.braking,
      vehicle.acceleration
    );
    const turned = Math.atan2(
      Math.sin(state.yaw - from.yaw),
      Math.cos(state.yaw - from.yaw)
    );
    lastYawRate = lerp(lastYawRate, turned / dt, 0.3);
    const cornering = clamp(
      state.speed * lastYawRate,
      -SPRINGS.hardestBend,
      SPRINGS.hardestBend
    );
    feelLanding(from, state, dt);
    const partTime = dt / PARTS_PER_STEP;
    for (let i = 1; i <= PARTS_PER_STEP; i++) {
      const place = interpolateState(from, state, i / PARTS_PER_STEP);
      const wheelSpeeds = Object.fromEntries(
        Object.keys(WHEELS).map((name) => [
          name,
          rollWheel(name, place, onRoad, partTime)
        ])
      );
      moveBody(wheelSpeeds, { speeding, cornering }, partTime);
    }
    lastState = state;
    previousPose = pose;
    pose = getPose();
  }

  // Metres that the front wheel is above a level road, or below it in a hole.
  const getFrontWheelHeight = () => wheels.front.height;

  // How to draw the rickshaw, `progress` of the way between two steps: metres up, radians nose up
  // and right side up, and how far each wheel is pushed up into the body.
  function read(progress) {
    const blend = (key) => lerp(previousPose[key], pose[key], progress);
    const travel = Object.keys(WHEELS).map((name) => [
      name,
      lerp(previousPose.wheels[name], pose.wheels[name], progress)
    ]);
    return {
      lift: blend('lift'),
      pitch: blend('pitch'),
      roll: blend('roll'),
      wheels: Object.fromEntries(travel)
    };
  }

  reset();
  return { update, jolt, read, getFrontWheelHeight, reset };
}
