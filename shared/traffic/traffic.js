import { getPlayerSize } from '../playerSize.js';
import { ACCIDENT, BUS_STOP, PHYSICS, STREET, TRAFFIC, TRIPS } from '../config.js';
import { clamp, lerp, moveTowards } from '../math.js';
import { createRandom } from '../random.js';
import { sortByArea } from './areas.js';
import { getBreakerAcceleration } from './breakerSpeed.js';
import { giveUpHalt, isLettingPass, updateHalt } from './busStops.js';
import { recover, skid, startCrash } from './crashedVehicle.js';
import { getPushOut } from '../street/footprint.js';
import { getAcceleration, getStoppingDistance } from './following.js';
import { giveWay } from './givingWay.js';
import { hearHorn, updateHornReaction } from './hornReaction.js';
import { chooseOffset, getGap, isInLine, isMoveSafe } from './laneChoice.js';
import { watchJam } from './jams.js';
import {
  getAlong,
  getGround,
  getHalfWidthOnRoad,
  seeObstacle,
  seePerson,
  seeVehicle
} from './roadView.js';
import { getRoom, keepInRoom } from './roomOnRoad.js';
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
// Closest anyone squeezes past something.
const PASSING_ROOM = 0.05;
// People further back than this from the front bumper are beside a vehicle, not in front of it.
const BESIDE = 0.4;
// Vehicles further apart than this, in metres, certainly do not touch.
const NEARBY = 0.5;
// How far to the side a bus looks for somebody alongside while it leaves a stop.
const NEXT_STEP_ASIDE = 0.3;
// What it leaves free to them.
const PULLING_OUT_ROOM = 0.2;
// Closer than this counts as touching another vehicle.
const BRUSHING_ROOM = 0.04;
// How fast somebody who is held up by another vehicle straightens up, in radians per second.
const STRAIGHTENING = 0.5;
// Metres around a driver on a trip in which anything matters, and how far behind them.
const SIGHT = TRAFFIC.lookAhead + 14;
const SIGHT_BEHIND = 18;
// Players come up from behind much faster than the traffic, so they are seen from further away.
const PLAYER_SIGHT_BEHIND = 28;
// The longest vehicle still counts when only its end is in sight.
const AREA_SIZE = SIGHT + TRAFFIC.kinds.bus.halfLength;
// Metres between two vehicles on trips that start or come back.
const TRIP_ROOM = 5;
// Slower than this while they still have to move over for a turn.
const MOVING_OVER_SPEED = 2.5;

// Everything about a vehicle that never changes, plus where it starts.
function createVehicle(kind, isWrongWay, random, path) {
  const size = TRAFFIC.kinds[kind];
  const furthest = TRAFFIC.halfWidth - size.halfWidth;
  const side = random() < 0.5 ? -1 : 1;
  const homeOffset = isWrongWay
    ? side * TRAFFIC.wrongWayOffset
    : lerp(-furthest, furthest, random());
  return {
    // What its distances are measured along: a road, or a trip from trips.js.
    path,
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
    decideIn: random() * TRAFFIC.decisionInterval,
    isEveningOnly: false,
    // How long its last step was, and what it knows about the road, from `readRoad`.
    stepTime: PHYSICS.timestep,
    pace: 1,
    speedLimit: Infinity,
    turnGap: Infinity
  };
}

// Puts a vehicle on the road, moving at its usual speed.
function placeVehicle(vehicle, distance) {
  vehicle.distance = distance;
  const room = getRoom(vehicle);
  if (room) {
    vehicle.homeOffset = room.lanes[Math.floor(vehicle.look * room.lanes.length)];
    vehicle.isWrongWay = room.isWrongWay;
  }
  // One by one, because an object that gets this many new fields through Object.assign is slow to read ever after,
  // and drivers read each other all the time.
  vehicle.offset = vehicle.homeOffset;
  vehicle.wantedOffset = vehicle.homeOffset;
  // Waiting for somebody alongside to pass before moving over.
  vehicle.isHolding = false;
  vehicle.speed = vehicle.cruiseSpeed;
  vehicle.velocity = vehicle.cruiseSpeed * vehicle.direction;
  vehicle.heading = 0;
  vehicle.turnRate = 0;
  vehicle.travelled = vehicle.travelled ?? 0;
  vehicle.shockLeft = 0;
  vehicle.pushLeft = 0;
  vehicle.pushSpeed = 0;
  // How to get past somebody who has stopped in front, from wayAround.js.
  vehicle.way = null;
  vehicle.planIn = 0;
  vehicle.reverseLeft = 0;
  vehicle.needsRoom = false;
  // The last horn they heard, from hornReaction.js.
  vehicle.horn = null;
  // What it does after an accident, from crashedVehicle.js.
  vehicle.crash = null;
  // Its speed just before it ran into a rickshaw, only during the step in which it does.
  vehicle.impactSpeed = null;
  // Waiting at a turn or in a jam, from givingWay.js and jams.js.
  vehicle.turnSignal = 0;
  vehicle.isGivingWay = false;
  vehicle.waited = 0;
  vehicle.heldUpBy = null;
  vehicle.stuckFor = 0;
  vehicle.barging = null;
  vehicle.bargeLeft = 0;
  // What a bus does at a stop, and the last stop that it is done with, from busStops.js.
  vehicle.halt = null;
  vehicle.passedStop = null;
  // Knocked over in an accident, so it cannot come back before it is picked up.
  vehicle.isDown = false;
  // Left the road, waiting for room to come back at the other end.
  vehicle.isAway = false;
  vehicle.place = getGround(vehicle);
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
      Array.from({ length: count }, () => createVehicle(kind, isWrongWay, random, road))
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
    rider.isAway ||= findTouched(rider, northbound).size > 0;
  }
  return [...northbound, ...wrongWay];
}

// The box around the main road, as wide as it is.
function getBounds(road) {
  const places = [];
  for (let along = 0; along <= road.length; along += 10) places.push(road.at(along));
  const [xs, zs] = [places.map(({ x }) => x), places.map(({ z }) => z)];
  const margin = 2 * STREET.roadHalfWidth;
  return {
    minX: Math.min(...xs) - margin,
    maxX: Math.max(...xs) + margin,
    minZ: Math.min(...zs) - margin,
    maxZ: Math.max(...zs) + margin
  };
}

// Whether a vehicle has a place on the map to itself, `room` metres around it.
function isAlone(vehicle, others, room) {
  const { x, z } = vehicle.place;
  return others.every(
    (other) =>
      other === vehicle ||
      other.isAway ||
      Math.hypot(other.place.x - x, other.place.z - z) >
        vehicle.halfLength + other.halfLength + room
  );
}

// The vehicles that drive the `trips` of trips.js, spread out along them. Nobody starts close to `clear`,
// places { x, z } on the map. The list is in the order of the fleets whatever the random numbers are, because
// the server and the pages have to mean the same vehicle by the same number. Those in `there` have their places.
function createTripVehicles(trips, random, clear, there = []) {
  const vehicles = [];
  const others = [...there];
  for (const { path, fleet } of trips) {
    const members = Object.entries(fleet).flatMap(([kind, count]) =>
      Array.from({ length: count }, () => createVehicle(kind, false, random, path))
    );
    const spacing = path.length / members.length;
    vehicles.push(...members);
    const placed = [];
    shuffle(members, random).forEach((vehicle, i) => {
      placeVehicle(vehicle, (i + 0.2 + random() * 0.6) * spacing);
      const { x, z } = vehicle.place;
      vehicle.isAway =
        !isAlone(vehicle, [...others, ...placed], TRIP_ROOM) ||
        clear.some((place) => Math.hypot(place.x - x, place.z - z) < CLEAR_OF_SPAWN);
      placed.push(vehicle);
    });
    others.push(...placed);
  }
  return vehicles;
}

// Those who only drive in the evening. They have random numbers of their own, so that everybody else does the
// same with and without them, and they are always in the list, so that it is as long at any time of day.
function createEveningVehicles(trips, seed, clear, { there, isEvening }) {
  const evening = trips.map(({ path, eveningFleet = {} }) => ({
    path,
    fleet: eveningFleet
  }));
  const vehicles = createTripVehicles(evening, createRandom(seed + 1), clear, there);
  for (const vehicle of vehicles) {
    vehicle.isEveningOnly = true;
    vehicle.isAway ||= !isEvening;
  }
  return vehicles;
}

// Which of `others` a vehicle is inside of, as a map from each to how deep in metres.
function findTouched(vehicle, others) {
  // Most are nowhere near, so the exact check is left for when it matters.
  const near = others.filter(
    (other) =>
      other.size &&
      Math.abs(other.distance - vehicle.distance) <
        vehicle.halfLength + other.halfLength + NEARBY &&
      Math.abs(other.offset - vehicle.offset) <
        getHalfWidthOnRoad(vehicle) + getHalfWidthOnRoad(other) + NEARBY
  );
  if (near.length === 0) return new Map();
  const ground = getGround(vehicle, BRUSHING_ROOM);
  return new Map(
    near
      .map((other) => [
        other,
        getPushOut(ground, getGround(other.source ?? other))?.depth ?? 0
      ])
      .filter(([, depth]) => depth > 0)
  );
}

// All the moving traffic of a map. It has no graphics or physics in it, so a server can run it. It drives
// the `trips` of trips.js, or up and down the main road of a map that has none.
// Drivers slow down for the `speedBreakers` of the map. `keepClear` says where players start, as
// distances along the road. More of them drive if `isEvening`.
export function createTraffic(
  road,
  {
    seed = SEED,
    speedBreakers = [],
    keepClear = [road.spawn],
    trips = [],
    isEvening = false
  } = {}
) {
  const random = createRandom(seed);
  const breakers = speedBreakers.filter(({ lane }) => lane === null);
  const { southEnd, northEnd } = getEnds(road);
  const clear = keepClear.map((distance) => road.at(distance));
  const vehicles =
    trips.length > 0
      ? createTripVehicles(trips, random, clear)
      : createVehicles(road, random, keepClear);
  const there = [...vehicles];
  vehicles.push(...createEveningVehicles(trips, seed, clear, { there, isEvening }));
  const bounds = getBounds(road);
  const roadSignals = road.signals.map((distance, index) => ({ distance, index }));
  let time = 0;
  let steps = 0;

  // Metres to the stop line of a signal this driver has to obey now, or Infinity.
  function getStopGap(vehicle) {
    if (vehicle.jumpsSignals) return Infinity;
    const { path } = vehicle;
    let least = Infinity;
    for (const { distance, index } of path.isLoop ? path.signals : roadSignals) {
      const line = distance - TRAFFIC.signal.stopBefore;
      const gap = getAlong(vehicle, vehicle.distance, line) - vehicle.halfLength;
      const colour = getSignalColour(time, index);
      if (gap < -0.5 || colour === 'green') continue;
      // Too close to stop when it changes, so they carry on through.
      if (colour === 'amber' && gap < getStoppingDistance(vehicle)) continue;
      least = Math.min(least, Math.max(gap, 0.1));
    }
    return least;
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

  // Hardest braking or gentlest speeding up that everything in front allows. Remembers which vehicle holds
  // this one up.
  function reactToRoadAhead(vehicle, others) {
    const { path } = vehicle;
    let acceleration = Math.min(
      getAcceleration(vehicle, Infinity, 0),
      getBreakerAcceleration(vehicle, path.isLoop ? path.breakers : breakers)
    );
    const stopGap = Math.min(getStopGap(vehicle), vehicle.turnGap);
    vehicle.heldUpBy = null;
    if (stopGap < TRAFFIC.lookAhead) {
      acceleration = Math.min(acceleration, getAcceleration(vehicle, stopGap, 0));
    }
    for (const other of others) {
      const gap = getGap(vehicle, other);
      const isAhead = (other.distance - vehicle.distance) * vehicle.direction > 0;
      // Waiting for a person who is right alongside could last for ever.
      const isPassing = other.isPerson && gap < -BESIDE;
      if (!isAhead || isPassing || gap > TRAFFIC.lookAhead) continue;
      if (gap < 0 && isLettingPass(other.source ?? other)) continue;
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
      const reaction = reactToLeader(vehicle, other, gap, room);
      if (reaction >= acceleration) continue;
      acceleration = reaction;
      vehicle.heldUpBy = other.size ? (other.source ?? other) : null;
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
      if (apart >= vehicle.halfLength + other.halfLength + 0.2) return false;
      const isCloser =
        Math.abs(other.offset - offset) < Math.abs(other.offset - vehicle.offset);
      return isCloser && isInLine(vehicle, other, offset, SCRAPING_ROOM);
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
    // The room gets narrow before a turn, whatever they had in mind.
    if (!hasPlan) vehicle.wantedOffset = keepInRoom(vehicle.wantedOffset, vehicle);
    const drift = vehicle.speed * Math.sin(vehicle.heading) * dt;
    const isBlocked = wouldScrape(vehicle, others, vehicle.offset + drift);
    // Straightens up beside someone instead of leaning on them.
    const isKeepingStraight = isBlocked || vehicle.isHolding;
    steerTowards(vehicle, isKeepingStraight ? vehicle.offset : vehicle.wantedOffset, dt);
    // Takes back the sideways part of the coming step.
    if (isBlocked) vehicle.offset -= vehicle.speed * Math.sin(vehicle.heading) * dt;
  }

  // Puts a vehicle somewhere on its trip where there is room and nobody sees it appear.
  function returnToTrip(vehicle, rickshaws) {
    placeVehicle(vehicle, random() * vehicle.path.length);
    const { x, z } = vehicle.place;
    const isSeen = rickshaws.some(
      (state) => Math.hypot(state.x - x, state.z - z) < TRIPS.returnDistance
    );
    vehicle.isAway = isSeen || !isAlone(vehicle, vehicles, ENTRY_ROOM);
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
      if (!isStoppedObstacle && !isStoppedRider) return false;
      const gap = getGap(vehicle, other);
      const isPassed = gap < -2 * (vehicle.halfLength + other.halfLength);
      return !isPassed && gap < TRAFFIC.wayAround.notice;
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
    if (findTouched(vehicle, others).size === 0) return;
    const { distance, offset, heading } = vehicle.previous;
    const before = findTouched({ ...vehicle, distance, offset, heading }, others);
    // Those who already touch may move apart, but not further into each other.
    const findHit = () =>
      [...findTouched(vehicle, others)]
        .filter(([other, depth]) => depth > (before.get(other) ?? 0) + 1e-4)
        .map(([other]) => other);
    if (findHit().length === 0) return;
    // Stops turning gently, or a rider would jerk upright. Counted from before this step, in which it may have
    // begun to turn back already.
    const change = vehicle.habits.maxTurnChange * dt;
    const turnRate = moveTowards(vehicle.previous.turnRate, 0, change);
    // Straightens up meanwhile, or two that lean on each other would stay there for ever.
    const fastestTurn = vehicle.size.steering?.fastestTurn ?? STRAIGHTENING;
    const straighter = moveTowards(heading, 0, fastestTurn * dt);
    Object.assign(vehicle, { offset, turnRate, heading: straighter });
    const hit = findHit();
    if (hit.length === 0) return;
    const slowest = Math.min(...hit.map(({ velocity }) => velocity * vehicle.direction));
    vehicle.distance = distance;
    vehicle.speed = clamp(slowest, 0, vehicle.speed);
    vehicle.heldUpBy = hit[0].source ?? hit[0];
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

  // Keeps a bus at its stop, whatever honks or pushes.
  function standAtStop(vehicle) {
    Object.assign(vehicle, { speed: 0, velocity: 0, turnRate: 0, horn: null });
    Object.assign(vehicle, { shockLeft: 0, pushLeft: 0, reverseLeft: 0 });
    Object.assign(vehicle, { way: null, planIn: 0, needsRoom: false, heldUpBy: null });
  }

  // Whoever is beside a bus that is leaving its stop, where it is going to be next.
  function findBesideWayOut(vehicle, others) {
    const side = Math.sign(vehicle.halt.offset - vehicle.offset);
    const nextOffset = vehicle.offset + side * NEXT_STEP_ASIDE;
    const next = { ...vehicle };
    roll(next, getStoppingDistance(vehicle) + NEXT_STEP_ASIDE);
    return others.find(
      (other) =>
        wouldScrape(vehicle, [other], nextOffset) ||
        (!other.isPerson && isTouchingAny(next, [withFootprint(other)], PULLING_OUT_ROOM))
    );
  }

  // Pulls a bus in to its stop or out of there, unless somebody alongside is in the way. Returns the hardest that it
  // may speed up.
  function followHalt(vehicle, others) {
    const { halt } = vehicle;
    vehicle.wantedOffset = halt.offset;
    if (halt.phase === 'leaving') {
      vehicle.isHolding = false;
      // Going on beside the kerb would lead into whoever is parked there.
      const beside = findBesideWayOut(vehicle, others);
      if (!beside) return halt.acceleration;
      vehicle.heldUpBy = beside.size ? (beside.source ?? beside) : null;
      return -vehicle.size.braking;
    }
    vehicle.isHolding = !isMoveSafe(vehicle, others, halt.offset);
    // Lets them get past, or it would drive beside them until it is too late.
    const slowing = vehicle.isHolding ? BUS_STOP.lettingPass - vehicle.speed : Infinity;
    return Math.min(halt.acceleration, slowing);
  }

  function drive(vehicle, others, rickshaws, dt) {
    if (vehicle.path.busStops && vehicle.kind === 'bus') updateHalt(vehicle, others, dt);
    if (vehicle.halt) vehicle.turnSignal = vehicle.halt.signal || vehicle.turnSignal;
    if (vehicle.halt?.isStanding) {
      standAtStop(vehicle);
      return;
    }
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
    const isHalting = vehicle.halt !== null && blockers.length === 0;
    if (isHalting) acceleration = Math.min(acceleration, followHalt(vehicle, others));
    vehicle.speed = Math.max(0, vehicle.speed + acceleration * dt);
    const hasPlan = blockers.length > 0 || isHalting;
    steer(vehicle, blockers.length > 0 ? rest : others, hasPlan, dt);
    moveForward(vehicle, { blockers, others, rickshaws }, dt);
  }

  // Whether a vehicle has reached the end of the road.
  function hasLeft({ direction, distance }) {
    return direction > 0 ? distance > northEnd : distance < southEnd;
  }

  // Everything on the main road that is no vehicle. All drivers of a map without trips see it the same way, so
  // this is worked out once in each step.
  function describeMainRoad({ rickshaws, obstacles, people }) {
    const viewer = { path: road };
    return {
      rickshaws: rickshaws.map((state) =>
        seeObstacle(viewer, state, getPlayerSize(state))
      ),
      obstacles: obstacles.map((obstacle) => seeObstacle(viewer, obstacle, obstacle)),
      people: people.map((person) => seePerson(viewer, person))
    };
  }

  // Whatever is close enough to a driver on a trip to be on their way, as they see it. `near` are the vehicles
  // that can be close enough.
  function describeWay(vehicle, near, { rickshaws, obstacles, people }) {
    const { x: placeX, z: placeZ, yaw } = vehicle.place;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const isInSight = ({ x, z }, reach = 0, behind = SIGHT_BEHIND) => {
      const awayX = x - placeX;
      const awayZ = z - placeZ;
      const furthest = SIGHT + reach;
      // Most are nowhere near.
      if (Math.abs(awayX) > furthest || Math.abs(awayZ) > furthest) return false;
      return awayX * forwardX + awayZ * forwardZ > -behind - reach;
    };
    const seen = { vehicles: [], rickshaws: [], obstacles: [], people: [] };
    for (const other of near) {
      const isDriving = other !== vehicle && other.size && !other.isAway;
      if (!isDriving || !isInSight(other.place, other.halfLength)) continue;
      if (vehicle.barging?.includes(other)) continue;
      seen.vehicles.push(seeVehicle(vehicle, other));
    }
    for (const state of rickshaws) {
      if (isInSight(state, 0, PLAYER_SIGHT_BEHIND))
        seen.rickshaws.push(seeObstacle(vehicle, state, getPlayerSize(state)));
    }
    for (const obstacle of obstacles) {
      if (isInSight(obstacle))
        seen.obstacles.push(seeObstacle(vehicle, obstacle, obstacle));
    }
    for (const person of people) {
      if (isInSight(person)) seen.people.push(seePerson(vehicle, person));
    }
    return seen;
  }

  // What a driver has to think about now: the `rickshaws`, and all `others` with them.
  function lookAround(vehicle, near, surroundings) {
    const seen = vehicle.path.isLoop
      ? describeWay(vehicle, near, surroundings)
      : {
          vehicles: vehicles.filter((other) => other !== vehicle && !other.isAway),
          ...surroundings.onMainRoad
        };
    const others = [];
    for (const things of [seen.vehicles, seen.rickshaws, seen.obstacles, seen.people]) {
      for (const thing of things) {
        const isNear =
          thing && Math.abs(thing.distance - vehicle.distance) < TRAFFIC.lookAhead + 10;
        if (isNear) others.push(thing);
      }
    }
    return { rickshaws: seen.rickshaws.filter(Boolean), others };
  }

  // The metres left to the end of a trip that does not go round, while a player is near it. They wait there,
  // because they would disappear in front of the player.
  function getGapToEnd({ path, distance, halfLength }, rickshaws) {
    if (!path.startsAgain) return Infinity;
    const { x, z } = path.samples.at(-1);
    const isSeen = rickshaws.some(
      (state) => Math.hypot(state.x - x, state.z - z) < TRIPS.startDistance
    );
    return isSeen ? path.length - path.step - distance - halfLength : Infinity;
  }

  // How fast a vehicle goes round the bends of a trip, where most can do `limit`. A long one takes them slowly.
  function getBendSpeed({ size: { cornerTurn } }, limit) {
    if (!cornerTurn) return limit;
    return Math.min(limit, (cornerTurn / TRIPS.turn.cornering) * limit ** 2);
  }

  // Lets a driver on a trip know about the road: how fast they can go, and whether they have to give way to
  // somebody `near`.
  function readRoad(vehicle, near, rickshaws, dt) {
    const { path, distance, offset, halfWidth } = vehicle;
    const { limit: usualLimit, room } = path.read(distance);
    const limit = getBendSpeed(vehicle, usualLimit);
    const hasToMoveOver =
      vehicle.turnSignal !== 0 &&
      (offset < room.from - halfWidth || offset > room.to + halfWidth);
    vehicle.isWrongWay = room.isWrongWay;
    vehicle.pace = room.pace;
    vehicle.speedLimit = hasToMoveOver ? Math.min(limit, MOVING_OVER_SPEED) : limit;
    vehicle.turnGap = Math.min(
      giveWay(vehicle, near, dt),
      getGapToEnd(vehicle, rickshaws)
    );
  }

  // After a step on a trip: starts the next round, and finds a way out of a jam.
  function finishStep(vehicle, rickshaws, dt) {
    const { path } = vehicle;
    vehicle.place = getGround(vehicle);
    if (!path.isLoop) return;
    const round = vehicle.distance - path.wrap(vehicle.distance);
    vehicle.distance -= round;
    vehicle.previous.distance -= round;
    const { x, z } = vehicle.place;
    if (path.startsAgain && round !== 0) {
      vehicle.isAway = rickshaws.some(
        (state) => Math.hypot(state.x - x, state.z - z) < TRIPS.startDistance
      );
      if (vehicle.isAway) return;
    }
    if (!watchJam(vehicle, dt) || vehicle.crash) return;
    vehicle.isAway = rickshaws.every(
      (state) => Math.hypot(state.x - x, state.z - z) > TRIPS.returnDistance
    );
  }

  // Whether a vehicle has no business on the road at this time of day. It leaves when nobody sees it.
  function isOffDuty({ isEveningOnly, isAway, place }, rickshaws) {
    if (!isEveningOnly || isEvening) return false;
    return (
      isAway ||
      rickshaws.every(
        ({ x, z }) => Math.hypot(x - place.x, z - place.z) > TRIPS.returnDistance
      )
    );
  }

  // Moves one vehicle on.
  function updateVehicle(vehicle, surroundings, dt) {
    // Those who are far away take longer steps.
    vehicle.stepTime = dt;
    const near = vehicle.path.isLoop ? surroundings.findNear(vehicle.place) : [];
    if (vehicle.path.isLoop) readRoad(vehicle, near, surroundings.rickshaws, dt);
    const { others, rickshaws } = lookAround(vehicle, near, surroundings);
    updateHornReaction(vehicle, dt);
    if (vehicle.crash) {
      giveUpHalt(vehicle);
      driveCrashed(vehicle, others, rickshaws, dt);
    } else drive(vehicle, others, rickshaws, dt);
    if (!vehicle.path.isLoop) vehicle.isAway = hasLeft(vehicle);
    finishStep(vehicle, surroundings.rickshaws, dt);
  }

  // How many steps a vehicle takes at once now: several if it is far from every player, and none until then.
  function getStepsToTake(vehicle, index, rickshaws) {
    if (!vehicle.path.isLoop) return 1;
    const { reach, skip } = TRIPS.awake;
    const { x, z } = vehicle.place;
    const isAwake = rickshaws.some(
      (state) => Math.hypot(state.x - x, state.z - z) < reach
    );
    if (isAwake) return 1;
    return (steps + index) % skip === 0 ? skip : 0;
  }

  // `rickshaws` are driving states with { x, z, yaw, speed }. `people` are those on the main road, as
  // { distance, offset }. `obstacles` lie still, as { x, z, yaw, halfWidth, halfLength }.
  function update(dt, { rickshaws = [], people = [], obstacles = [] } = {}) {
    time += dt;
    steps++;
    const walking = people.map(({ distance, offset }) => road.at(distance, offset));
    const players = rickshaws.map((state) => ({ place: state, speed: state.speed }));
    const onRoad = [...vehicles.filter(({ isAway }) => !isAway), ...players];
    const surroundings = { rickshaws, obstacles, people: walking };
    if (trips.length === 0) surroundings.onMainRoad = describeMainRoad(surroundings);
    else surroundings.findNear = sortByArea(onRoad, AREA_SIZE, ({ place }) => place);
    vehicles.forEach((vehicle, i) => {
      rememberPlace(vehicle);
      vehicle.impactSpeed = null;
      if (isOffDuty(vehicle, rickshaws)) {
        vehicle.isAway = true;
        return;
      }
      if (vehicle.isAway) {
        if (vehicle.isDown) return;
        if (vehicle.path.isLoop) returnToTrip(vehicle, rickshaws);
        else comeBack(vehicle);
        return;
      }
      const count = getStepsToTake(vehicle, i, rickshaws);
      if (count > 0) updateVehicle(vehicle, surroundings, dt * count);
    });
  }

  // Lets a vehicle have the accident `impact`, as judged by impact.js. A two-wheeler falls over and is
  // no longer part of the traffic until `bringBack`. Anything bigger stops for a while.
  function crash(vehicle, impact) {
    if (vehicle.size.isTwoWheeler) vehicle.isAway = vehicle.isDown = true;
    else startCrash(vehicle, impact, vehicle.path.at(vehicle.distance).yaw);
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

  // Lets everyone in front of a rickshaw, given as a driving state, hear its horn, or the
  // bang of a silencer.
  function honk(rickshaw, { isBang = false } = {}) {
    for (const vehicle of vehicles) {
      if (vehicle.isAway) continue;
      const source = seeObstacle(vehicle, rickshaw, getPlayerSize(rickshaw));
      if (!source) continue;
      const direction = Math.cos(source.footprint.yaw) < 0 ? -1 : 1;
      hearHorn(vehicle, source, direction, random, isBang);
    }
  }

  // Where a vehicle is on the map, `progress` of the way from the last step to this one.
  // `cornering` is how hard it turns right, in metres per second squared.
  // It is asked for every vehicle in every step, so it must not copy the whole vehicle.
  function getPlacement(vehicle, progress = 1) {
    const { previous, direction, path } = vehicle;
    const between = (name) => lerp(previous[name], vehicle[name], progress);
    const { x, z, yaw, bend = 0 } = path.at(between('distance'), between('offset'));
    const speed = between('speed');
    return {
      x,
      z,
      yaw: yaw + (direction > 0 ? 0 : Math.PI) - between('heading') * direction,
      cornering: (between('turnRate') + bend * speed) * speed * direction,
      travelled: between('travelled')
    };
  }

  // Everybody who is on the main road now, by where they are along it, for the people who cross there.
  function getMainRoadTraffic() {
    if (trips.length === 0) return vehicles;
    return vehicles.flatMap((vehicle) => {
      if (vehicle.isAway) return [];
      const { x, z } = vehicle.place;
      // Most are on other roads, which this finds out faster.
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ)
        return [];
      const { distance, offset } = road.nearest(x, z);
      const isOnRoad =
        distance > 0 && distance < road.length && Math.abs(offset) < STREET.roadHalfWidth;
      if (!isOnRoad) return [];
      const { speed, halfWidth, halfLength } = vehicle;
      const facing = Math.cos(vehicle.place.yaw - road.at(distance).yaw);
      const direction = facing < 0 ? -1 : 1;
      return [{ distance, offset, direction, speed, halfWidth, halfLength }];
    });
  }

  // Lets the vehicles of the evening join the others, or go home. They come and go out of sight.
  function setEvening(isOn) {
    isEvening = isOn;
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
    getMainRoadTraffic,
    getSignalColours,
    setEvening,
    // Seconds since it started.
    getTime: () => time
  };
}
