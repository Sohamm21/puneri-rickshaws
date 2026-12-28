import { ACCIDENT, RICKSHAW, TRAFFIC } from '../config.js';
import { angleDifference, clamp, lerp, moveTowards } from '../math.js';
import { createRandom } from '../random.js';
import { getBreakerAcceleration } from './breakerSpeed.js';
import { recover, skid, startCrash } from './crashedVehicle.js';
import { getPushOut } from '../street/footprint.js';
import { getAcceleration, getStoppingDistance } from './following.js';
import { hearHorn, updateHornReaction } from './hornReaction.js';
import {
  chooseOffset,
  getGap,
  getHalfWidthOnRoad,
  isInLine,
  isMoveSafe
} from './laneChoice.js';
import { getSignalColour } from './signalTimer.js';
import { steerTowards } from './steering.js';
import { findWayAround, isTouchingAny, roll, rollBack } from './wayAround.js';

const SEED = 5150;
// Nobody starts this close to where the players do.
const CLEAR_OF_SPAWN = 26;
// Metres behind somebody that a driver needs to cross over to their other side.
const CROSSING_ROOM = 5;
const ENTRY_ROOM = 9;
const TOUCHING_ROOM = 0.14;
const SCRAPING_ROOM = 0.08;
// Slower than this counts as stopped.
const STOPPED = 0.5;
// Rickshaws and things on the road slower than this are steered round by their exact shape.
const BLOCKING_SPEED = 1;
const STUCK_SPEED = 0.15;
const RICKSHAW_SIZE = {
  halfWidth: RICKSHAW.halfWidth,
  halfLength: RICKSHAW.halfLength
};
// Closest anyone squeezes past something.
const PASSING_ROOM = 0.05;
// People further back than this from the front bumper are beside a vehicle, not in front of it.
const BESIDE = 0.4;
// Vehicles further apart than this, in metres, certainly do not touch.
const NEARBY = 0.5;
// Closer than this counts as touching another vehicle.
const BRUSHING_ROOM = 0.04;
// How fast somebody who is held up by another vehicle straightens up, in radians per second.
const STRAIGHTENING = 0.5;

// Everything about a vehicle that never changes, plus where it starts.
function createVehicle(kind, isWrongWay, random) {
  const size = TRAFFIC.kinds[kind];
  const furthest = TRAFFIC.halfWidth - size.halfWidth;
  const side = random() < 0.5 ? -1 : 1;
  const homeOffset = isWrongWay
    ? side * TRAFFIC.wrongWayOffset
    : lerp(-furthest, furthest, random());
  return {
    kind,
    size,
    habits: TRAFFIC.habits[size.habits ?? 'calm'],
    halfWidth: size.halfWidth,
    halfLength: size.halfLength,
    isWrongWay,
    // 1 is north, -1 is south.
    direction: isWrongWay ? -1 : 1,
    homeOffset,
    cruiseSpeed: isWrongWay
      ? TRAFFIC.wrongWaySpeed
      : lerp(size.minSpeed, size.maxSpeed, random()),
    jumpsSignals: isWrongWay || random() < (TRAFFIC.signal.jumperShare[kind] ?? 0),
    look: random(),
    decideIn: random() * TRAFFIC.decisionInterval
  };
}

// Puts a vehicle on the road, moving at its usual speed.
function placeVehicle(vehicle, distance) {
  Object.assign(vehicle, {
    distance,
    offset: vehicle.homeOffset,
    wantedOffset: vehicle.homeOffset,
    // Waiting for somebody alongside to pass before moving over.
    isHolding: false,
    speed: vehicle.cruiseSpeed,
    velocity: vehicle.cruiseSpeed * vehicle.direction,
    heading: 0,
    turnRate: 0,
    travelled: vehicle.travelled ?? 0,
    shockLeft: 0,
    pushLeft: 0,
    pushSpeed: 0,
    // How to get past somebody who has stopped in front, from wayAround.js.
    way: null,
    planIn: 0,
    reverseLeft: 0,
    needsRoom: false,
    // The last horn they heard, from hornReaction.js.
    horn: null,
    // What it does after an accident, from crashedVehicle.js.
    crash: null,
    // Its speed just before it ran into a rickshaw, only during the step in which it does.
    impactSpeed: null,
    // Knocked over in an accident, so it cannot come back before it is picked up.
    isDown: false,
    // Left the road, waiting for room to come back at the other end.
    isAway: false
  });
  rememberPlace(vehicle);
}

// Keeps the last position, so the screen can show moments in between.
export function rememberPlace(vehicle) {
  const { distance, offset, speed, heading, turnRate, travelled } = vehicle;
  vehicle.previous = { distance, offset, speed, heading, turnRate, travelled };
}

// Fixed shuffle, so kinds of vehicle are mixed along the road.
function shuffle(items, random) {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

// Where vehicles come onto the road and leave it, out of the players' sight.
export function getEnds({ start, end }) {
  return { southEnd: start - TRAFFIC.runUp, northEnd: end + TRAFFIC.runUp };
}

// `keepClear` are the distances along the road that nobody starts close to.
function createVehicles(road, random, keepClear) {
  const { southEnd, northEnd } = getEnds(road);
  const createFleet = (counts, isWrongWay) =>
    Object.entries(counts).flatMap(([kind, count]) =>
      Array.from({ length: count }, () => createVehicle(kind, isWrongWay, random))
    );
  const northbound = createFleet(TRAFFIC.counts, false);
  const wrongWay = createFleet(TRAFFIC.wrongWay, true);
  for (const group of [shuffle(northbound, random), wrongWay]) {
    const spacing = (northEnd - southEnd) / group.length;
    group.forEach((vehicle, i) => {
      placeVehicle(vehicle, southEnd + (i + 0.3 + random() * 0.4) * spacing);
      vehicle.isAway = keepClear.some(
        (distance) => Math.abs(vehicle.distance - distance) < CLEAR_OF_SPAWN
      );
    });
  }
  for (const rider of wrongWay) {
    rider.isAway ||= findTouched(road, rider, northbound).size > 0;
  }
  return [...northbound, ...wrongWay];
}

// The ground a vehicle covers on the map, `margin` metres larger on every side.
function getGround(road, { distance, offset, heading, direction, size }, margin = 0) {
  const { x, z, yaw } = road.at(distance, offset);
  return {
    x,
    z,
    yaw: yaw + (direction > 0 ? 0 : Math.PI) - heading * direction,
    halfWidth: size.halfWidth + margin,
    halfLength: size.halfLength + margin
  };
}

// Which of `others` a vehicle is inside of, as a map from each to how deep in metres.
function findTouched(road, vehicle, others) {
  // Most are nowhere near, so the exact check is left for when it matters.
  const near = others.filter(
    ({ size, distance, offset, halfLength, halfWidth, heading }) =>
      size &&
      Math.abs(distance - vehicle.distance) < vehicle.halfLength + halfLength + NEARBY &&
      Math.abs(offset - vehicle.offset) <
        getHalfWidthOnRoad(vehicle) +
          getHalfWidthOnRoad({ halfWidth, halfLength, heading }) +
          NEARBY
  );
  if (near.length === 0) return new Map();
  const ground = getGround(road, vehicle, BRUSHING_ROOM);
  return new Map(
    near
      .map((other) => [other, getPushOut(ground, getGround(road, other))?.depth ?? 0])
      .filter(([, depth]) => depth > 0)
  );
}

// All the moving traffic on the main road of a map. It has no graphics or physics in it, so a server can run it.
// Drivers slow down for the `speedBreakers` of the map. `keepClear` says where players start, as
// distances along the road.
export function createTraffic(
  road,
  { seed = SEED, speedBreakers = [], keepClear = [road.spawn] } = {}
) {
  const random = createRandom(seed);
  const breakers = speedBreakers.filter(({ lane }) => lane === null);
  const { southEnd, northEnd } = getEnds(road);
  const vehicles = createVehicles(road, random, keepClear);
  let time = 0;

  // A rickshaw or something lying on the road, wider when it is across it. `footprint` is the
  // exact ground it covers, on a straightened road.
  function describeObstacle({ x, z, yaw, speed = 0 }, { halfWidth, halfLength }) {
    const { distance, offset } = road.nearest(x, z);
    const turn = angleDifference(road.at(distance).yaw, yaw);
    const cos = Math.abs(Math.cos(turn));
    const sin = Math.abs(Math.sin(turn));
    return {
      isObstacle: true,
      speed: Math.abs(speed),
      footprint: { halfWidth, halfLength, x: offset, z: -distance, yaw: turn },
      distance,
      offset,
      velocity: speed * Math.cos(turn),
      halfLength: halfLength * cos + halfWidth * sin,
      halfWidth: halfWidth * cos + halfLength * sin
    };
  }

  // Metres to the stop line of a signal this driver has to obey now, or Infinity.
  function getStopGap(vehicle) {
    if (vehicle.jumpsSignals) return Infinity;
    const gaps = road.signals.map((distance, i) => {
      const line = distance - TRAFFIC.signal.stopBefore;
      const gap = line - vehicle.distance - vehicle.halfLength;
      if (gap < -0.5 || getSignalColour(time, i) === 'green') return Infinity;
      // Too close to stop when it changes, so they carry on through.
      const isTooLate =
        getSignalColour(time, i) === 'amber' && gap < getStoppingDistance(vehicle);
      return isTooLate ? Infinity : Math.max(gap, 0.1);
    });
    return Math.min(...gaps);
  }

  // Follows something in front, or creeps out from behind it while steering round.
  function reactToLeader(vehicle, other, gap, room) {
    const leaderSpeed = other.velocity * vehicle.direction;
    const isStopped = other.isObstacle && Math.abs(leaderSpeed) < STOPPED;
    const isHeadOn = other.direction === -vehicle.direction;
    const spare =
      isStopped || isHeadOn ? Math.min(TRAFFIC.roomBehindStopped, gap / 2) : 0;
    const following = getAcceleration(vehicle, gap - spare, leaderSpeed);
    const isSteeringRound =
      !other.isPerson &&
      !vehicle.isHolding &&
      !isInLine(vehicle, other, vehicle.wantedOffset, room);
    if (!isSteeringRound) return following;
    const creep = clamp(gap - TRAFFIC.creepGap, 0, TRAFFIC.creepSpeed);
    const wantedSpeed = Math.max(0, leaderSpeed) + creep;
    const creeping = clamp(
      (wantedSpeed - vehicle.speed) * 3,
      -TRAFFIC.hardestBraking,
      vehicle.size.acceleration
    );
    return Math.max(following, creeping);
  }

  // Whether somebody close in front is between a driver and the side they are moving to. They have
  // to let that one get ahead first, or they would cut through them.
  function isCuttingAcross(vehicle, other, gap) {
    const { offset, wantedOffset } = vehicle;
    const isBetween = (other.offset - offset) * (other.offset - wantedOffset) < 0;
    return isBetween && !other.isPerson && gap > 0 && gap < CROSSING_ROOM;
  }

  // Hardest braking or gentlest speeding up that everything in front allows.
  function reactToRoadAhead(vehicle, others) {
    let acceleration = Math.min(
      getAcceleration(vehicle, Infinity, 0),
      getBreakerAcceleration(vehicle, breakers)
    );
    const stopGap = getStopGap(vehicle);
    if (stopGap < TRAFFIC.lookAhead) {
      acceleration = Math.min(acceleration, getAcceleration(vehicle, stopGap, 0));
    }
    for (const other of others) {
      const gap = getGap(vehicle, other);
      const isAhead = (other.distance - vehicle.distance) * vehicle.direction > 0;
      // Waiting for a person who is right alongside could last for ever.
      const isPassing = other.isPerson && gap < -BESIDE;
      if (!isAhead || isPassing || gap > TRAFFIC.lookAhead) continue;
      // Keeps a little less room than when choosing a path, so it can use the one it chose.
      const room = other.isPerson ? vehicle.size.sideRoom : PASSING_ROOM;
      const isMovingOver = Math.abs(vehicle.wantedOffset - vehicle.offset) > 0.1;
      const isInTheWay =
        isInLine(vehicle, other, vehicle.offset, room) ||
        (isMovingOver &&
          gap > 0 &&
          isInLine(vehicle, other, vehicle.wantedOffset, room)) ||
        (isMovingOver && isCuttingAcross(vehicle, other, gap));
      if (!isInTheWay) continue;
      acceleration = Math.min(acceleration, reactToLeader(vehicle, other, gap, room));
    }
    return acceleration;
  }

  // Someone bumped from behind is pushed along. Anyone else hit hard slows down to glare.
  function feelRickshaw(vehicle, rickshaw) {
    if (!isTouchingAny(vehicle, [rickshaw], TOUCHING_ROOM)) return;
    const push = rickshaw.velocity * vehicle.direction;
    const isBehind =
      (rickshaw.distance - vehicle.distance) * vehicle.direction < -vehicle.halfLength;
    if (isBehind && push > vehicle.speed) {
      vehicle.pushLeft = TRAFFIC.pushTime;
      vehicle.pushSpeed = Math.min(push, vehicle.cruiseSpeed * 1.25);
    } else if (!isBehind && Math.abs(push - vehicle.speed) > TRAFFIC.shockSpeed) {
      vehicle.shockLeft = TRAFFIC.shockTime;
    }
  }

  // Whether drifting to `offset` would scrape somebody right alongside.
  function wouldScrape(vehicle, others, offset) {
    return others.some((other) => {
      const apart = Math.abs(other.distance - vehicle.distance);
      const isAlongside = apart < vehicle.halfLength + other.halfLength + 0.2;
      const isCloser =
        Math.abs(other.offset - offset) < Math.abs(other.offset - vehicle.offset);
      return isAlongside && isCloser && isInLine(vehicle, other, offset, SCRAPING_ROOM);
    });
  }

  // Picks a path now and then, unless there already is a plan, and steers along it.
  function steer(vehicle, others, hasPlan, dt) {
    vehicle.decideIn -= dt;
    if (!hasPlan && vehicle.decideIn <= 0) {
      const chosen = chooseOffset(vehicle, others);
      const hasChanged = chosen !== vehicle.wantedOffset;
      vehicle.decideIn = hasChanged
        ? vehicle.habits.commitment
        : TRAFFIC.decisionInterval;
      vehicle.wantedOffset = chosen;
      vehicle.isHolding = !isMoveSafe(vehicle, others, chosen);
    }
    const drift = vehicle.speed * Math.sin(vehicle.heading) * dt;
    const isBlocked = wouldScrape(vehicle, others, vehicle.offset + drift);
    // Straightens up beside someone instead of leaning on them.
    const isKeepingStraight = isBlocked || vehicle.isHolding;
    steerTowards(vehicle, isKeepingStraight ? vehicle.offset : vehicle.wantedOffset, dt);
    // Takes back the sideways part of the coming step.
    if (isBlocked) vehicle.offset -= vehicle.speed * Math.sin(vehicle.heading) * dt;
  }

  function comeBack(vehicle) {
    const start = vehicle.direction > 0 ? southEnd : northEnd;
    const isRoom = vehicles.every(
      (other) =>
        other.isAway ||
        Math.abs(other.distance - start) >
          vehicle.halfLength + other.halfLength + ENTRY_ROOM
    );
    if (isRoom) placeVehicle(vehicle, start);
  }

  // What the driver does with the pedals, unless they are being shoved or are in shock.
  function getWantedAcceleration(vehicle, others) {
    if (vehicle.shockLeft > 0) return -TRAFFIC.shockBraking;
    const reaction = reactToRoadAhead(vehicle, others);
    // Even a shoved driver brakes for what is in front.
    if (vehicle.pushLeft === 0 || reaction < -TRAFFIC.kinds.bus.braking) return reaction;
    // Eases off as they reach the speed of whoever is pushing, or they would stutter.
    const shove = (vehicle.pushSpeed - vehicle.speed) * TRAFFIC.pushFirmness;
    return Math.max(reaction, Math.min(shove, TRAFFIC.pushAcceleration));
  }

  // Whether there is room to reverse.
  function isClearBehind(vehicle, others) {
    return others.every((other) => {
      const isInFront = (other.distance - vehicle.distance) * vehicle.direction > 0;
      const gap = -getGap(vehicle, other) - 2 * (vehicle.halfLength + other.halfLength);
      return (
        isInFront || gap > 0.5 || !isInLine(vehicle, other, vehicle.offset, PASSING_ROOM)
      );
    });
  }

  // Whatever has stopped close in front and has to be steered round by its exact shape.
  function findBlockers(vehicle, others) {
    return others.filter((other) => {
      const isStoppedObstacle = other.isObstacle && other.speed < BLOCKING_SPEED;
      // Riders going the wrong way wait for the others to pass.
      const isStoppedRider =
        other.isWrongWay && !vehicle.isWrongWay && other.speed < STOPPED;
      const gap = getGap(vehicle, other);
      const isPassed = gap < -2 * (vehicle.halfLength + other.halfLength);
      return (
        (isStoppedObstacle || isStoppedRider) &&
        !isPassed &&
        gap < TRAFFIC.wayAround.notice
      );
    });
  }

  // Vehicles have no footprint of their own until somebody has to steer round them.
  function withFootprint(blocker) {
    if (blocker.footprint) return blocker;
    const { distance, offset, halfLength, size } = blocker;
    const { halfWidth } = size;
    return {
      distance,
      halfLength,
      footprint: { x: offset, z: -distance, yaw: 0, halfWidth, halfLength }
    };
  }

  // Works out a path past the blockers every now and then.
  function planWay(vehicle, blockers, others, dt) {
    vehicle.planIn -= dt;
    if (vehicle.planIn > 0) return;
    vehicle.planIn = TRAFFIC.wayAround.interval;
    const canReverse = vehicle.speed < STUCK_SPEED;
    const isAllowed = (offset) => isMoveSafe(vehicle, others, offset);
    const way =
      findWayAround(vehicle, blockers, { canReverse: false, isAllowed }) ??
      findWayAround(vehicle, blockers, { canReverse });
    vehicle.way = way;
    vehicle.needsRoom = false;
    if (!way) {
      if (canReverse) vehicle.planIn = TRAFFIC.wayAround.retryInterval;
      return;
    }
    vehicle.wantedOffset = way.offset;
    vehicle.isHolding = !isAllowed(way.offset);
    if (way.reverse === 0) return;
    vehicle.needsRoom = !isClearBehind(vehicle, others);
    if (!vehicle.needsRoom) vehicle.reverseLeft = way.reverse;
  }

  // Goes back a little for somebody in front who needs to reverse.
  function giveRoom(vehicle, others) {
    if (vehicle.speed > STUCK_SPEED) return;
    const gaps = others
      .filter(
        (other) =>
          other.needsRoom &&
          other.direction === vehicle.direction &&
          (other.distance - vehicle.distance) * vehicle.direction > 0 &&
          isInLine(vehicle, other, vehicle.offset, PASSING_ROOM)
      )
      .map((other) => getGap(vehicle, other));
    const missing = TRAFFIC.wayAround.roomToGive - Math.min(...gaps);
    if (missing <= 0) return;
    vehicle.needsRoom = !isClearBehind(vehicle, others);
    if (!vehicle.needsRoom) vehicle.reverseLeft = missing;
  }

  function reverse(vehicle, others, dt) {
    if (!isClearBehind(vehicle, others)) {
      vehicle.reverseLeft = 0;
      return;
    }
    const metres = TRAFFIC.wayAround.reverseSpeed * dt;
    vehicle.reverseLeft = Math.max(0, vehicle.reverseLeft - metres);
    Object.assign(vehicle, { speed: 0, velocity: 0, turnRate: 0 });
    rollBack(vehicle, metres);
  }

  // Drops to the speed of a rickshaw it has run into, so it does not shove it down the road.
  function brakeOnImpact(vehicle, rickshaws) {
    for (const rickshaw of rickshaws) {
      const rickshawSpeed = Math.max(0, rickshaw.velocity * vehicle.direction);
      if (vehicle.speed <= rickshawSpeed || !isTouchingAny(vehicle, [rickshaw])) continue;
      const backedOff = { ...vehicle };
      roll(backedOff, -TRAFFIC.bumperDepth);
      // Somebody touching its side is not in its way.
      if (isTouchingAny(backedOff, [rickshaw])) continue;
      vehicle.impactSpeed = vehicle.speed;
      vehicle.speed = rickshawSpeed;
      vehicle.pushLeft = 0;
    }
  }

  // Takes back a step that ends inside another vehicle: first only its sideways part, and if that
  // is not enough all of it, dropping to the speed of whoever is in the way.
  function keepOffOthers(vehicle, others, dt) {
    if (findTouched(road, vehicle, others).size === 0) return;
    const { distance, offset, heading } = vehicle.previous;
    const before = findTouched(road, { ...vehicle, distance, offset, heading }, others);
    // Those who already touch may move apart, but not further into each other.
    const findHit = () =>
      [...findTouched(road, vehicle, others)]
        .filter(([other, depth]) => depth > (before.get(other) ?? 0) + 1e-4)
        .map(([other]) => other);
    if (findHit().length === 0) return;
    // Stops turning gently, or a rider would jerk upright.
    const change = vehicle.habits.maxTurnChange * dt;
    const turnRate = moveTowards(vehicle.turnRate, 0, change);
    // Straightens up meanwhile, or two that lean on each other would stay there for ever.
    const straighter = moveTowards(heading, 0, STRAIGHTENING * dt);
    Object.assign(vehicle, { offset, turnRate, heading: straighter });
    const hit = findHit();
    if (hit.length === 0) return;
    const slowest = Math.min(...hit.map(({ velocity }) => velocity * vehicle.direction));
    vehicle.distance = distance;
    vehicle.speed = clamp(slowest, 0, vehicle.speed);
    if (findHit().length > 0) vehicle.heading = heading;
  }

  // Drives on without ever pushing into something that has stopped, or into another vehicle.
  function moveForward(vehicle, { blockers, others, rickshaws }, dt) {
    const before = { distance: vehicle.distance, offset: vehicle.offset };
    const metres = vehicle.speed * dt;
    const wasTouching = isTouchingAny(vehicle, blockers);
    roll(vehicle, metres);
    if (!wasTouching && isTouchingAny(vehicle, blockers)) {
      if (isTouchingAny(vehicle, rickshaws)) vehicle.impactSpeed = vehicle.speed;
      Object.assign(vehicle, before, { speed: 0, turnRate: 0 });
    }
    keepOffOthers(vehicle, others, dt);
    brakeOnImpact(vehicle, rickshaws);
    vehicle.velocity = vehicle.speed * vehicle.direction;
    vehicle.travelled += vehicle.speed * dt;
  }

  // Brakes to a halt after an accident, without running into anybody else.
  function driveCrashed(vehicle, others, rickshaws, dt) {
    const blockers = findBlockers(vehicle, others).map(withFootprint);
    const reaction = reactToRoadAhead(vehicle, others);
    const braking = Math.min(reaction, -ACCIDENT.vehicle.braking);
    vehicle.speed = Math.max(0, vehicle.speed + braking * dt);
    skid(vehicle, dt, {
      canMoveTo: (offset) => !wouldScrape(vehicle, others, offset),
      isClearBehind: () => isClearBehind(vehicle, others)
    });
    moveForward(vehicle, { blockers, others, rickshaws }, dt);
    recover(vehicle, dt);
  }

  function drive(vehicle, others, rickshaws, dt) {
    const found = findBlockers(vehicle, others);
    const blockers = found.map(withFootprint);
    const rest =
      found.length > 0 ? others.filter((other) => !found.includes(other)) : others;
    if (vehicle.reverseLeft === 0) {
      if (blockers.length > 0) planWay(vehicle, blockers, rest, dt);
      else Object.assign(vehicle, { way: null, planIn: 0, needsRoom: false });
      giveRoom(vehicle, others);
    }
    if (vehicle.reverseLeft > 0) {
      reverse(vehicle, rest, dt);
      return;
    }
    for (const rickshaw of rickshaws) feelRickshaw(vehicle, rickshaw);
    vehicle.shockLeft = Math.max(0, vehicle.shockLeft - dt);
    vehicle.pushLeft = Math.max(0, vehicle.pushLeft - dt);

    // With a way past the blockers, only the rest of the traffic matters.
    const { way } = vehicle;
    const hasWay = blockers.length > 0 && way?.reverse === 0 && !vehicle.isHolding;
    let acceleration = getWantedAcceleration(vehicle, hasWay ? rest : others);
    if (hasWay && way.isSlow) {
      const slowing = (TRAFFIC.creepSpeed - vehicle.speed) * 3;
      const hardest = TRAFFIC.wayAround.braking;
      acceleration = Math.min(acceleration, Math.max(slowing, -hardest));
    }
    vehicle.speed = Math.max(0, vehicle.speed + acceleration * dt);
    steer(vehicle, blockers.length > 0 ? rest : others, blockers.length > 0, dt);
    moveForward(vehicle, { blockers, others, rickshaws }, dt);
  }

  // Whether a vehicle has reached the end of the road.
  function hasLeft({ direction, distance }) {
    return direction > 0 ? distance > northEnd : distance < southEnd;
  }

  // `rickshaws` are driving states with { x, z, yaw, speed }. `people` are those on the road, as
  // { distance, offset }. `obstacles` lie still, as { x, z, yaw, halfWidth, halfLength }.
  function update(dt, { rickshaws = [], people = [], obstacles = [] } = {}) {
    time += dt;
    const described = rickshaws.map((state) => describeObstacle(state, RICKSHAW_SIZE));
    const lying = obstacles.map((obstacle) => describeObstacle(obstacle, obstacle));
    const walking = people.map(({ distance, offset }) => ({
      isPerson: true,
      distance,
      offset,
      velocity: 0,
      halfLength: 0.4,
      halfWidth: 0.35
    }));
    for (const vehicle of vehicles) {
      rememberPlace(vehicle);
      vehicle.impactSpeed = null;
      if (vehicle.isAway) {
        if (!vehicle.isDown) comeBack(vehicle);
        continue;
      }
      const nearby = [...vehicles, ...described, ...lying, ...walking].filter(
        (other) =>
          other !== vehicle &&
          !other.isAway &&
          Math.abs(other.distance - vehicle.distance) < TRAFFIC.lookAhead + 10
      );
      updateHornReaction(vehicle, dt);
      if (vehicle.crash) driveCrashed(vehicle, nearby, described, dt);
      else drive(vehicle, nearby, described, dt);
      vehicle.isAway = hasLeft(vehicle);
    }
  }

  // Lets a vehicle have the accident `impact`, as judged by impact.js. A two-wheeler falls over and is
  // no longer part of the traffic until `bringBack`. Anything bigger stops for a while.
  function crash(vehicle, impact) {
    if (vehicle.size.isTwoWheeler) vehicle.isAway = vehicle.isDown = true;
    else startCrash(vehicle, impact, road.at(vehicle.distance).yaw);
  }

  // Lets a two-wheeler that fell over come back at the start of the road, as somebody else.
  function bringBack(vehicle) {
    vehicle.isDown = false;
  }

  // Forgets every accident, for a new game.
  function clearAccidents() {
    for (const vehicle of vehicles)
      Object.assign(vehicle, { crash: null, isDown: false });
  }

  // Lets everyone in front of a rickshaw, given as a driving state, hear its horn.
  function honk(rickshaw) {
    const source = describeObstacle(rickshaw, RICKSHAW_SIZE);
    const direction = Math.cos(source.footprint.yaw) < 0 ? -1 : 1;
    for (const vehicle of vehicles) {
      if (!vehicle.isAway) hearHorn(vehicle, source, direction, random);
    }
  }

  // Where a vehicle is on the map, `progress` of the way from the last step to this one.
  // `cornering` is how hard it turns right, in metres per second squared.
  function getPlacement({ previous, direction, ...now }, progress = 1) {
    const between = (name) => lerp(previous[name], now[name], progress);
    const { x, z, yaw } = road.at(between('distance'), between('offset'));
    return {
      x,
      z,
      yaw: yaw + (direction > 0 ? 0 : Math.PI) - between('heading') * direction,
      cornering: between('turnRate') * between('speed') * direction,
      travelled: between('travelled')
    };
  }

  const getSignalColours = () => road.signals.map((_, i) => getSignalColour(time, i));

  return {
    vehicles,
    update,
    honk,
    crash,
    bringBack,
    clearAccidents,
    getPlacement,
    getSignalColours,
    // Seconds since it started.
    getTime: () => time
  };
}
