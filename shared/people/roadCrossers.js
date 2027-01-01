// Everyone who crosses the road. What changes while playing, and shows: distance, offset, turn,
// stride, pace, run, hand and fall. Only for deciding: direction, isWaiting, waitLeft, hornLeft,
// velocity, plan, planLeft, handChoice and the shared random. All else follows from the seed.
import { PEOPLE, STREET } from '../config.js';
import { clamp, lerp } from '../math.js';
import { createRandom } from '../random.js';
import {
  createStride,
  easeVelocity,
  slowDownFor,
  takeSteps,
  turnTowards
} from './bodyMotion.js';
import { BODY_ROOM, placeCrossers } from './crosserPlaces.js';
import {
  describeRickshaw,
  findRowMiddle,
  getGap,
  isTouching,
  seenFrom
} from './crosserRickshaws.js';
import { asVehicle, createHand, updateHand } from './crosserHand.js';
import { getCrossingSpeed, getPlannedSpeed, PLANS, updatePlan } from './crosserPlan.js';
import { getVisibility, isLying, startFall, updateFall } from './fallenPerson.js';
import { createLook } from './personLook.js';

const { crossing: CROSSING, accident: ACCIDENT } = PEOPLE;
const DEFAULT_SEED = 1077;
const TURN_BACK_TIME = 1.2;
// Metres before the waiting place where their last step ends.
const KERB_REACHED = 0.04;
const SAFE = { isInPath: false, willMeet: false, escape: 1, arrival: Infinity };

// Someone waiting at the kerb. `id` is their place in the list, the same for the same seed.
function createCrosser({ home, isBold }, id, random) {
  const side = random() < 0.5 ? -1 : 1;
  const isDistracted = random() < CROSSING.distractedShare;
  const look = createLook(random);
  // Staring at a phone is the usual reason.
  const isOnPhone = isDistracted && random() < 0.7;
  return {
    ...look,
    id,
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

// Whether one danger needs an answer before another: whoever is in the way first, then whoever
// will be, and the rickshaw that arrives soonest.
function isMoreUrgent(danger, other) {
  if (danger.isInPath !== other.isInPath) return danger.isInPath;
  if (danger.willMeet !== other.willMeet) return danger.willMeet;
  return danger.arrival < other.arrival;
}

// `onKnockdown` is called with { rickshawIndex, crosser } whenever a rickshaw hits someone hard
// enough to knock them over. Without `canKnockDown` that never happens by itself, only by
// `throwOver`. The same `seed` always gives the same people.
export function createRoadCrossers(
  road,
  layout,
  crossings,
  { onKnockdown = () => {}, canKnockDown = true, seed = DEFAULT_SEED } = {}
) {
  const random = createRandom(seed);
  const crossers = placeCrossers(road, layout, crossings, random).map((place, id) =>
    createCrosser(place, id, random)
  );

  // Compares the crosser's next few seconds with the rickshaw's.
  // `escape` is the quicker way out for someone already in front of it: 1 onwards, -1 back.
  function judgeRickshaw(crosser, rickshaw, notice) {
    if (rickshaw.speed < CROSSING.slowSpeed) return SAFE;
    const place = road.at(crosser.distance, crosser.offset);
    const { ahead, across } = seenFrom(rickshaw, place);
    const gap = ahead * rickshaw.travel - rickshaw.halfLength;
    const hasPassed = gap < -2 * rickshaw.halfLength - BODY_ROOM;
    if (hasPassed || gap > rickshaw.speed * notice) return SAFE;

    const eastward =
      Math.cos(place.yaw) * rickshaw.right.x - Math.sin(place.yaw) * rickshaw.right.z;
    const drift = crosser.direction * getCrossingSpeed(crosser) * eastward;
    const arrival = Math.max(0, gap) / rickshaw.speed;
    const departure = arrival + (2 * rickshaw.halfLength + BODY_ROOM) / rickshaw.speed;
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
      escape: onwards > -0.4 ? 1 : -1,
      arrival
    };
  }

  // The most urgent danger from any of the rickshaws.
  function judgeDanger(crosser, rickshaws, notice) {
    let worst = SAFE;
    for (const rickshaw of rickshaws) {
      const danger = judgeRickshaw(crosser, rickshaw, notice);
      if (isMoreUrgent(danger, worst)) worst = danger;
    }
    return worst;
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

  // Stands at the kerb until it is their turn and the road looks clear.
  function wait(crosser, rickshaws, vehicles, dt) {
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
      !judgeDanger(crosser, rickshaws, notice).willMeet &&
      !isTrafficComing(crosser, vehicles);
    if (isSafe) Object.assign(crosser, { isWaiting: false, plan: PLANS.go, planLeft: 0 });
  }

  // Whether they are about to walk into this rickshaw, also one that stands across the road.
  function isBlockedByRickshaw(crosser, rickshaw, across, dt) {
    const next = road.at(crosser.distance, getNextOffset(crosser, across, dt));
    const now = seenFrom(rickshaw, road.at(crosser.distance, crosser.offset));
    const then = seenFrom(rickshaw, next);
    const isCloser =
      Math.abs(then.across) < Math.abs(now.across) ||
      getGap(then, rickshaw) < getGap(now, rickshaw);
    return isCloser && isTouching(then, BODY_ROOM + 0.15, rickshaw);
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

  // Walks on across the road, giving way to whatever comes.
  function cross(crosser, rickshaws, vehicles, dt) {
    const danger = judgeDanger(crosser, rickshaws, getReactionTime(crosser));
    updatePlan(crosser, danger, dt);
    const planned = getPlannedSpeed(crosser);
    const heading = Math.sign(planned);
    const toKerb = CROSSING.waitOffset - crosser.offset * heading;
    const across =
      heading * slowDownFor(toKerb, Math.abs(planned), CROSSING.acceleration);
    const vehicle = findVehicleInTheWay(crosser, vehicles, across, dt);
    const blocker =
      across !== 0 &&
      rickshaws.find((rickshaw) => isBlockedByRickshaw(crosser, rickshaw, across, dt));
    if (vehicle) {
      walkRound(crosser, vehicle, vehicles, dt);
    } else if (blocker) {
      const middle = findRowMiddle(blocker, rickshaws, BODY_ROOM);
      const away = crosser.distance < middle ? -1 : 1;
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

  // Throws them the way the rickshaw was going.
  function throwFrom(crosser, rickshaw, { across }, pose) {
    const { yaw } = getPlacement(crosser);
    const speed = rickshaw.speed * ACCIDENT.throwShare;
    // Mostly forwards. A hit near one corner also throws them out to that side.
    const sideways = clamp(across / rickshaw.halfWidth, -1, 1) * 0.45;
    const push = (axis) =>
      speed *
      (rickshaw.forward[axis] * rickshaw.travel + rickshaw.right[axis] * sideways);
    Object.assign(crosser, createStride(crosser.stride));
    crosser.velocity = { across: 0, along: 0 };
    crosser.fall = startFall({
      velocity: { x: push('x'), z: push('z') },
      yaw,
      pose
    });
  }

  // Knocks somebody over exactly as it happened on another page: `rickshaw` is the driving state that
  // hit them, `place` where they were, as { distance, offset, turn }, and `pose` how they end up.
  function throwOver(crosser, { rickshaw: state, place, pose }) {
    Object.assign(crosser, place);
    const rickshaw = describeRickshaw(road, state);
    const seen = seenFrom(rickshaw, road.at(crosser.distance, crosser.offset));
    throwFrom(crosser, rickshaw, seen, pose);
  }

  // Moves them by metres on the map instead of along and across the road.
  function moveOnRoad(crosser, moveX, moveZ) {
    const { x, z } = road.at(crosser.distance, crosser.offset);
    const { distance, offset } = road.nearest(x + moveX, z + moveZ);
    crosser.distance = distance;
    crosser.offset = offset;
  }

  // Falls, slides and lies there.
  function slideOn(crosser, dt) {
    // Parked vehicles stop them sliding off the road.
    const furthest = Math.max(Math.abs(crosser.offset), STREET.drivingHalfWidth);
    const { x, z } = updateFall(crosser.fall, dt);
    moveOnRoad(crosser, x, z);
    crosser.offset = clamp(crosser.offset, -furthest, furthest);
  }

  // Lets somebody lie there. Someone new comes once every rickshaw is out of sight.
  function lieOnRoad(crosser, rickshaws, dt) {
    slideOn(crosser, dt);
    const isLongGone =
      crosser.fall.stillFor >
      ACCIDENT.lyingTime + ACCIDENT.fadeTime + ACCIDENT.returnDelay;
    if (!isLongGone) return;
    const place = road.at(crosser.distance, crosser.offset);
    const isOutOfSight = rickshaws.every(
      (rickshaw) =>
        Math.hypot(place.x - rickshaw.x, place.z - rickshaw.z) > PEOPLE.viewDistance
    );
    if (isOutOfSight) startAgain(crosser);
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
  function meet(crosser, rickshaw) {
    const seen = seenFrom(rickshaw, road.at(crosser.distance, crosser.offset));
    if (!isTouching(seen, BODY_ROOM, rickshaw)) return;
    if (rickshaw.speed > ACCIDENT.knockdownSpeed) {
      if (!canKnockDown) return;
      throwFrom(crosser, rickshaw, seen, crosser.random());
      onKnockdown({ rickshawIndex: rickshaw.index, crosser });
      return;
    }
    const side = Math.sign(seen.across) || 1;
    const push = side * (rickshaw.halfWidth + BODY_ROOM - Math.abs(seen.across));
    moveOnRoad(crosser, rickshaw.right.x * push, rickshaw.right.z * push);
  }

  // Lets a rickshaw, given as a driving state, meet everybody who is on their feet.
  function meetRickshaw(state) {
    const rickshaw = { ...describeRickshaw(road, state), index: 0 };
    for (const crosser of crossers) if (!crosser.fall) meet(crosser, rickshaw);
  }

  // Lets everybody wait for another while than usual before they first cross.
  function shuffleWaits(randomWait) {
    for (const crosser of crossers) crosser.waitLeft = randomWait() * CROSSING.maxWait;
  }

  // `rickshawStates` are the driving states { x, z, yaw, speed } of all rickshaws, and `vehicles`
  // the moving ones from shared/traffic.
  function update(rickshawStates, dt, vehicles = []) {
    const rickshaws = rickshawStates.map((state, index) => ({
      ...describeRickshaw(road, state),
      index
    }));
    const ownVehicles = rickshaws
      .map((rickshaw) => asVehicle(road, rickshaw))
      .filter(Boolean);
    const oncoming = [...vehicles, ...ownVehicles];
    for (const crosser of crossers) {
      updateHand(crosser, oncoming, crossers, dt);
      if (crosser.fall) {
        lieOnRoad(crosser, rickshaws, dt);
        continue;
      }
      crosser.hornLeft = Math.max(0, crosser.hornLeft - dt);
      if (crosser.isWaiting) wait(crosser, rickshaws, vehicles, dt);
      else cross(crosser, rickshaws, vehicles, dt);
      for (const rickshaw of rickshaws) {
        if (!crosser.fall) meet(crosser, rickshaw);
      }
    }
  }

  // Lets everyone in front of a rickshaw, given as a driving state, hear its horn. The odd one
  // carries on regardless, but nobody does after a bang.
  function honk(rickshawState, { isBang = false } = {}) {
    const rickshaw = describeRickshaw(road, rickshawState);
    const { reach, reachAcross, ignoredShare, memory, wait: holdBack } = CROSSING.horn;
    for (const crosser of crossers) {
      if (crosser.fall) continue;
      const place = road.at(crosser.distance, crosser.offset);
      const { ahead, across } = seenFrom(rickshaw, place);
      const isMeant = ahead > 0 && ahead < reach && Math.abs(across) < reachAcross;
      if (!isMeant || (crosser.random() < ignoredShare && !isBang)) continue;
      crosser.hornLeft = memory;
      if (crosser.isWaiting) crosser.waitLeft = Math.max(crosser.waitLeft, holdBack);
    }
  }

  // Where to draw them, which way they face, and their fall if they are down.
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

  return {
    crossers,
    update,
    honk,
    throwOver,
    slideOn,
    meetRickshaw,
    shuffleWaits,
    getPlacement,
    getPeopleOnRoad,
    getPeopleInTraffic
  };
}
