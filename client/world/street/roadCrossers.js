import { PEOPLE, RICKSHAW, STREET } from '../../../shared/config.js';
import { isInOpening } from '../../../shared/map/kerbs.js';
import { clamp, lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import {
  createStride,
  easeVelocity,
  slowDownFor,
  takeSteps,
  turnTowards
} from './bodyMotion.js';
import { asVehicle, createHand, updateHand } from './crosserHand.js';
import { getCrossingSpeed, getPlannedSpeed, PLANS, updatePlan } from './crosserPlan.js';
import { getVisibility, isLying, startFall, updateFall } from './fallenPerson.js';
import { createLook } from './personLook.js';

const { crossing: CROSSING, accident: ACCIDENT } = PEOPLE;
const SEED = 1077;
const BODY_ROOM = 0.35;
const SPREAD = 0.9;
// How far from a zebra crossing people walk to avoid waiting in a lane, in metres.
const MOST_DETOUR = 12;
const TURN_BACK_TIME = 1.2;
// Metres before the waiting place where their last step ends.
const KERB_REACHED = 0.04;
// How much of the road's length each thing beside the kerb blocks, either side of its middle.
const OBSTACLE_REACH = {
  parkedCars: 2.6,
  parkedScooters: 1.2,
  hedges: 1.5,
  stalls: 1.8,
  trees: 0.9,
  lamps: 0.7,
  signals: 0.7
};

// Where someone can walk straight across without going through anything on either side, and
// without waiting in the mouth of a lane.
export function isCrossable(layout, distance) {
  const isFree = Object.entries(OBSTACLE_REACH).every(([kind, reach]) =>
    layout[kind].every((item) => !(Math.abs(item.distance - distance) < reach))
  );
  const isAtMouth = Object.keys(layout.kerbOpenings).some((side) =>
    isInOpening(layout.kerbOpenings, side, distance, BODY_ROOM)
  );
  return isFree && !isAtMouth;
}

// The nearest free place to cross beside a zebra crossing that ends in the mouth of a lane.
function findBesideMouth(layout, wanted, taken) {
  for (let away = 0; away <= MOST_DETOUR; away += 0.5) {
    for (const distance of [wanted - away, wanted + away]) {
      const isTaken = taken.some((other) => Math.abs(other - distance) < SPREAD);
      if (!isTaken && isCrossable(layout, distance)) return distance;
    }
  }
  return null;
}

function placeOnZebras(layout, crossings, random) {
  return crossings.flatMap((crossing) => {
    const count = CROSSING.minPerZebra + Math.floor(random() * CROSSING.extraPerZebra);
    const isAtMouth = Object.keys(layout.kerbOpenings).some((side) =>
      isInOpening(layout.kerbOpenings, side, crossing)
    );
    const places = [];
    for (let i = 0; i < count; i++) {
      const wanted = crossing + (i - (count - 1) / 2) * SPREAD;
      const place = isAtMouth ? findBesideMouth(layout, wanted, places) : wanted;
      if (place !== null && isCrossable(layout, place)) places.push(place);
    }
    return places;
  });
}

function placeJaywalkers(layout, random) {
  const places = [];
  let distance = STREET.startDistance + CROSSING.jaywalkerSpacing / 2;
  while (distance < STREET.endDistance - 5) {
    if (isCrossable(layout, distance)) {
      places.push(distance);
      distance += CROSSING.jaywalkerSpacing * (0.6 + random() * 0.8);
    } else {
      distance += 1;
    }
  }
  return places;
}

function createCrosser(home, isBold, random) {
  const side = random() < 0.5 ? -1 : 1;
  const isDistracted = random() < CROSSING.distractedShare;
  const look = createLook(random);
  // Staring at a phone is the usual reason.
  const isOnPhone = isDistracted && random() < 0.7;
  return {
    ...look,
    isDistracted,
    isOnPhone,
    home,
    isBold,
    distance: home,
    offset: side * CROSSING.waitOffset,
    // The side they are walking to: 1 is east, -1 is west.
    direction: -side,
    isWaiting: true,
    waitLeft: random() * CROSSING.maxWait,
    // Seconds for which they still mind a horn.
    hornLeft: 0,
    // Set once a rickshaw has knocked them over.
    fall: null,
    speed: lerp(CROSSING.minSpeed, CROSSING.maxSpeed, random()),
    turn: (side * Math.PI) / 2,
    ...createStride(random() * 10),
    ...createHand({ isOnPhone, pattern: look.pattern }),
    velocity: { across: 0, along: 0 },
    // What they decided to do about the rickshaw, and for how long they stick to it.
    plan: PLANS.go,
    planLeft: 0,
    random
  };
}

// The rickshaw's own directions, and how it is moving along them.
function describeRickshaw(road, { x, z, yaw, speed = 0 }) {
  return {
    x,
    z,
    speed: Math.abs(speed),
    travel: speed < 0 ? -1 : 1,
    forward: { x: -Math.sin(yaw), z: -Math.cos(yaw) },
    right: { x: Math.cos(yaw), z: -Math.sin(yaw) },
    roadDistance: road.nearest(x, z).distance
  };
}

function seenFrom(rickshaw, { x, z }) {
  const dx = x - rickshaw.x;
  const dz = z - rickshaw.z;
  return {
    ahead: dx * rickshaw.forward.x + dz * rickshaw.forward.z,
    across: dx * rickshaw.right.x + dz * rickshaw.right.z
  };
}

function isTouching({ ahead, across }, room) {
  return (
    Math.abs(ahead) < RICKSHAW.halfLength + room &&
    Math.abs(across) < RICKSHAW.halfWidth + room
  );
}

// `onKnockdown` is called whenever the rickshaw hits someone hard enough to knock them over.
export function createRoadCrossers(road, layout, crossings, onKnockdown = () => {}) {
  const random = createRandom(SEED);
  const crossers = [
    ...placeOnZebras(layout, crossings, random).map((home) => ({ home, isBold: false })),
    ...placeJaywalkers(layout, random).map((home) => ({ home, isBold: true }))
  ].map(({ home, isBold }) => createCrosser(home, isBold, random));

  // Compares the crosser's next few seconds with the rickshaw's.
  // `escape` is the quicker way out for someone already in front of it: 1 onwards, -1 back.
  function judgeDanger(crosser, rickshaw, notice) {
    const safe = { isInPath: false, willMeet: false, escape: 1 };
    if (rickshaw.speed < CROSSING.slowSpeed) return safe;
    const place = road.at(crosser.distance, crosser.offset);
    const { ahead, across } = seenFrom(rickshaw, place);
    const gap = ahead * rickshaw.travel - RICKSHAW.halfLength;
    const hasPassed = gap < -2 * RICKSHAW.halfLength - BODY_ROOM;
    if (hasPassed || gap > rickshaw.speed * notice) return safe;

    const eastward =
      Math.cos(place.yaw) * rickshaw.right.x - Math.sin(place.yaw) * rickshaw.right.z;
    const drift = crosser.direction * getCrossingSpeed(crosser) * eastward;
    const arrival = Math.max(0, gap) / rickshaw.speed;
    const departure = arrival + (2 * RICKSHAW.halfLength + BODY_ROOM) / rickshaw.speed;
    const atArrival = across + drift * arrival;
    const atDeparture = across + drift * departure;
    const isOverrun = atArrival * atDeparture < 0;
    const closest = isOverrun ? 0 : Math.min(Math.abs(atArrival), Math.abs(atDeparture));
    const hasStopped = !crosser.isWaiting && crosser.plan === PLANS.stop;
    const room = CROSSING.safeGap + (hasStopped ? CROSSING.restartGap : 0);
    const onwards = across * Math.sign(drift);
    return {
      isInPath: Math.abs(across) < CROSSING.safeGap,
      willMeet: closest < room,
      // People would rather finish crossing than turn round.
      escape: onwards > -0.4 ? 1 : -1
    };
  }

  // Whether a moving vehicle will reach the crosser too soon for stepping out.
  function isTrafficComing({ distance, isDistracted, isBold }, vehicles) {
    let safeGap = isBold ? CROSSING.boldTrafficGap : CROSSING.carefulTrafficGap;
    if (isDistracted) safeGap = CROSSING.distractedTrafficGap;
    return vehicles.some((vehicle) => {
      if (vehicle.isAway || vehicle.speed < 0.5) return false;
      const ahead = (distance - vehicle.distance) * vehicle.direction;
      return (
        ahead > -vehicle.halfLength - BODY_ROOM &&
        ahead - vehicle.halfLength < vehicle.speed * safeGap
      );
    });
  }

  // Where they would come to a stop if they kept going across for one more frame.
  function getNextOffset({ offset }, across, dt) {
    const stopping = across ** 2 / (2 * CROSSING.acceleration);
    return offset + across * dt + Math.sign(across) * stopping;
  }

  // The vehicle that they are about to walk into the side of, if any.
  function findVehicleInTheWay(crosser, vehicles, across, dt) {
    const { distance, offset } = crosser;
    const next = getNextOffset(crosser, across, dt);
    return vehicles.find(
      (vehicle) =>
        !vehicle.isAway &&
        Math.abs(vehicle.distance - distance) < vehicle.halfLength + BODY_ROOM &&
        Math.abs(vehicle.offset - next) < vehicle.halfWidth + BODY_ROOM &&
        Math.abs(vehicle.offset - next) < Math.abs(vehicle.offset - offset)
    );
  }

  // Moves one frame on, speeding up or slowing down towards the wanted velocity.
  function step(crosser, wanted, dt) {
    const { across = 0, along = 0 } = wanted;
    const { velocity } = crosser;
    easeVelocity(velocity, wanted, CROSSING.acceleration * dt);
    crosser.offset = clamp(
      crosser.offset + velocity.across * dt,
      -CROSSING.waitOffset,
      CROSSING.waitOffset
    );
    crosser.distance += velocity.along * dt;
    takeSteps(crosser, Math.hypot(velocity.across, velocity.along), dt);
    if (across === 0 && along === 0) return;
    const facing = Math.atan2(-across, along);
    crosser.turn = turnTowards(crosser.turn, facing, CROSSING.turnRate, dt);
  }

  function chooseNotice({ isDistracted, isBold, hornLeft }) {
    if (hornLeft > 0) return CROSSING.carefulNotice;
    if (isDistracted) return CROSSING.distractedReactionTime;
    return isBold ? CROSSING.boldNotice : CROSSING.carefulNotice;
  }

  function wait(crosser, rickshaw, vehicles, dt) {
    const fromHome = crosser.home - crosser.distance;
    if (Math.abs(fromHome) > 0.2) {
      // They had to walk round something on the way over.
      const speed = slowDownFor(Math.abs(fromHome), crosser.speed, CROSSING.acceleration);
      step(crosser, { along: Math.sign(fromHome) * speed }, dt);
      return;
    }
    step(crosser, {}, dt);
    crosser.waitLeft -= dt;
    if (crosser.waitLeft > TURN_BACK_TIME) return;
    const facingRoad = (-crosser.direction * Math.PI) / 2;
    crosser.turn = turnTowards(crosser.turn, facingRoad, CROSSING.turnRate, dt);
    if (crosser.waitLeft > 0) return;
    const notice = chooseNotice(crosser);
    const isSafe =
      !judgeDanger(crosser, rickshaw, notice).willMeet &&
      !isTrafficComing(crosser, vehicles);
    if (isSafe) Object.assign(crosser, { isWaiting: false, plan: PLANS.go, planLeft: 0 });
  }

  function isBlockedByRickshaw(crosser, rickshaw, across, dt) {
    const next = road.at(crosser.distance, getNextOffset(crosser, across, dt));
    const now = seenFrom(rickshaw, road.at(crosser.distance, crosser.offset));
    const then = seenFrom(rickshaw, next);
    const isCloser = Math.abs(then.across) < Math.abs(now.across);
    return isCloser && isTouching(then, BODY_ROOM + 0.15);
  }

  // Goes to the nearer end of a vehicle that has stopped, or waits for a moving one to pass.
  function walkRound(crosser, vehicle, vehicles, dt) {
    const along = (crosser.distance < vehicle.distance ? -1 : 1) * crosser.speed;
    const next = crosser.distance + along * dt;
    const isSqueezedIn = vehicles.some(
      (other) =>
        other !== vehicle &&
        !other.isAway &&
        Math.abs(other.offset - crosser.offset) < other.halfWidth + BODY_ROOM / 2 &&
        Math.abs(other.distance - next) < other.halfLength + BODY_ROOM &&
        Math.abs(other.distance - next) < Math.abs(other.distance - crosser.distance)
    );
    const canWalk = vehicle.speed < 0.3 && !isSqueezedIn;
    step(crosser, canWalk ? { along } : {}, dt);
  }

  // How many seconds ahead someone in the middle of the road sees a rickshaw coming.
  function getReactionTime({ isDistracted, hornLeft }) {
    if (hornLeft > 0) return CROSSING.horn.notice;
    return isDistracted ? CROSSING.distractedReactionTime : CROSSING.reactionTime;
  }

  function cross(crosser, rickshaw, vehicles, dt) {
    const danger = judgeDanger(crosser, rickshaw, getReactionTime(crosser));
    updatePlan(crosser, danger, dt);
    const planned = getPlannedSpeed(crosser);
    const heading = Math.sign(planned);
    const toKerb = CROSSING.waitOffset - crosser.offset * heading;
    const across =
      heading * slowDownFor(toKerb, Math.abs(planned), CROSSING.acceleration);
    const vehicle = findVehicleInTheWay(crosser, vehicles, across, dt);
    if (vehicle) {
      walkRound(crosser, vehicle, vehicles, dt);
    } else if (across !== 0 && isBlockedByRickshaw(crosser, rickshaw, across, dt)) {
      const away = crosser.distance < rickshaw.roadDistance ? -1 : 1;
      step(crosser, { along: away * crosser.speed }, dt);
    } else {
      step(crosser, { across }, dt);
    }
    if (toKerb > KERB_REACHED) return;
    crosser.isWaiting = true;
    crosser.waitLeft = lerp(CROSSING.minWait, CROSSING.maxWait, crosser.random());
    // Someone who ran back is on the side they came from, and still has to cross.
    crosser.direction = -Math.sign(crosser.offset);
  }

  function knockOver(crosser, rickshaw, { across }) {
    const { yaw } = getPlacement(crosser);
    const speed = rickshaw.speed * ACCIDENT.throwShare;
    // Mostly forwards. A hit near one corner also throws them out to that side.
    const sideways = clamp(across / RICKSHAW.halfWidth, -1, 1) * 0.45;
    const push = (axis) =>
      speed *
      (rickshaw.forward[axis] * rickshaw.travel + rickshaw.right[axis] * sideways);
    Object.assign(crosser, createStride(crosser.stride));
    crosser.velocity = { across: 0, along: 0 };
    crosser.fall = startFall({
      velocity: { x: push('x'), z: push('z') },
      yaw,
      pose: crosser.random()
    });
    onKnockdown();
  }

  function moveOnRoad(crosser, moveX, moveZ) {
    const { x, z } = road.at(crosser.distance, crosser.offset);
    const { distance, offset } = road.nearest(x + moveX, z + moveZ);
    crosser.distance = distance;
    crosser.offset = offset;
  }

  function lieOnRoad(crosser, rickshaw, dt) {
    // Parked vehicles stop them sliding off the road.
    const furthest = Math.max(Math.abs(crosser.offset), STREET.drivingHalfWidth);
    const { x, z } = updateFall(crosser.fall, dt);
    moveOnRoad(crosser, x, z);
    crosser.offset = clamp(crosser.offset, -furthest, furthest);

    const { x: placeX, z: placeZ } = road.at(crosser.distance, crosser.offset);
    const away = Math.hypot(placeX - rickshaw.x, placeZ - rickshaw.z);
    const isLongGone =
      crosser.fall.stillFor >
      ACCIDENT.lyingTime + ACCIDENT.fadeTime + ACCIDENT.returnDelay;
    if (isLongGone && away > PEOPLE.viewDistance) startAgain(crosser);
  }

  // Someone else with the same clothes turns up at the kerb.
  function startAgain(crosser) {
    Object.assign(crosser, {
      fall: null,
      distance: crosser.home,
      offset: -crosser.direction * CROSSING.waitOffset,
      isWaiting: true,
      waitLeft: CROSSING.minWait,
      hornLeft: 0
    });
  }

  // Someone the rickshaw reaches is knocked over at speed, or nudged aside when it is slow.
  function meetRickshaw(crosser, rickshaw) {
    const seen = seenFrom(rickshaw, road.at(crosser.distance, crosser.offset));
    if (!isTouching(seen, BODY_ROOM)) return;
    if (rickshaw.speed > ACCIDENT.knockdownSpeed) {
      knockOver(crosser, rickshaw, seen);
      return;
    }
    const side = Math.sign(seen.across) || 1;
    const push = side * (RICKSHAW.halfWidth + BODY_ROOM - Math.abs(seen.across));
    moveOnRoad(crosser, rickshaw.right.x * push, rickshaw.right.z * push);
  }

  // `vehicles` are the moving ones from shared/traffic.
  function update(rickshawState, dt, vehicles = []) {
    const rickshaw = describeRickshaw(road, rickshawState);
    const ownVehicle = asVehicle(road, rickshaw);
    const oncoming = ownVehicle ? [...vehicles, ownVehicle] : vehicles;
    for (const crosser of crossers) {
      updateHand(crosser, oncoming, crossers, dt);
      if (crosser.fall) {
        lieOnRoad(crosser, rickshaw, dt);
        continue;
      }
      crosser.hornLeft = Math.max(0, crosser.hornLeft - dt);
      if (crosser.isWaiting) wait(crosser, rickshaw, vehicles, dt);
      else cross(crosser, rickshaw, vehicles, dt);
      meetRickshaw(crosser, rickshaw);
    }
  }

  // Lets everyone in front of a rickshaw, given as a driving state, hear its horn. The odd one
  // carries on regardless.
  function honk(rickshawState) {
    const rickshaw = describeRickshaw(road, rickshawState);
    const { reach, reachAcross, ignoredShare, memory, wait: holdBack } = CROSSING.horn;
    for (const crosser of crossers) {
      if (crosser.fall) continue;
      const place = road.at(crosser.distance, crosser.offset);
      const { ahead, across } = seenFrom(rickshaw, place);
      const isMeant = ahead > 0 && ahead < reach && Math.abs(across) < reachAcross;
      if (!isMeant || crosser.random() < ignoredShare) continue;
      crosser.hornLeft = memory;
      if (crosser.isWaiting) crosser.waitLeft = Math.max(crosser.waitLeft, holdBack);
    }
  }

  function getPlacement({ distance, offset, turn, fall }) {
    const { x, z, yaw } = road.at(distance, offset);
    if (!fall) return { x, z, yaw: yaw + turn };
    return { x, z, yaw: fall.yaw, fall, visibility: getVisibility(fall) };
  }

  // Everyone lying where a wheel could go over them.
  function getPeopleOnRoad() {
    return crossers
      .filter(({ fall }) => fall && isLying(fall) && getVisibility(fall) > 0.5)
      .map((crosser) => {
        const { x, z } = road.at(crosser.distance, crosser.offset);
        return { x, z, direction: crosser.fall.direction };
      });
  }

  // Everyone standing, walking or lying where traffic has to stop for them.
  function getPeopleInTraffic() {
    return crossers.filter(
      ({ offset, fall }) =>
        Math.abs(offset) < STREET.drivingHalfWidth && !(fall && getVisibility(fall) < 0.5)
    );
  }

  return { crossers, update, honk, getPlacement, getPeopleOnRoad, getPeopleInTraffic };
}
