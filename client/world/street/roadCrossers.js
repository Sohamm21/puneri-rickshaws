import { PEOPLE, RICKSHAW, STREET } from '../../../shared/config.js';
import { clamp, lerp, moveTowards } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createLook } from './personLook.js';

const { crossing: CROSSING } = PEOPLE;
const SEED = 1077;
const BODY_ROOM = 0.35;
const SPREAD = 0.9;
const TURN_BACK_TIME = 1.2;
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

// Where someone can walk straight across without going through anything on either side.
export function isCrossable(layout, distance) {
  return Object.entries(OBSTACLE_REACH).every(([kind, reach]) =>
    layout[kind].every((item) => !(Math.abs(item.distance - distance) < reach))
  );
}

function placeOnZebras(layout, crossings, random) {
  return crossings.flatMap((crossing) => {
    const count = CROSSING.minPerZebra + Math.floor(random() * CROSSING.extraPerZebra);
    return Array.from(
      { length: count },
      (_, i) => crossing + (i - (count - 1) / 2) * SPREAD
    ).filter((distance) => isCrossable(layout, distance));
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
  return {
    ...createLook(random),
    isDistracted,
    // Staring at a phone is the usual reason.
    isOnPhone: isDistracted && random() < 0.7,
    home,
    isBold,
    distance: home,
    offset: side * CROSSING.waitOffset,
    // The side they are walking to: 1 is east, -1 is west.
    direction: -side,
    isWaiting: true,
    waitLeft: random() * CROSSING.maxWait,
    // Seconds since they were knocked over, or null while on their feet.
    fallenFor: null,
    thrown: null,
    speed: lerp(CROSSING.minSpeed, CROSSING.maxSpeed, random()),
    turn: (side * Math.PI) / 2,
    travelled: random() * 10,
    pace: 0,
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
    const drift = crosser.direction * crosser.speed * eastward;
    const arrival = Math.max(0, gap) / rickshaw.speed;
    const departure = arrival + (2 * RICKSHAW.halfLength + BODY_ROOM) / rickshaw.speed;
    const atArrival = across + drift * arrival;
    const atDeparture = across + drift * departure;
    const isOverrun = atArrival * atDeparture < 0;
    const closest = isOverrun ? 0 : Math.min(Math.abs(atArrival), Math.abs(atDeparture));
    const onwards = across * Math.sign(drift);
    return {
      isInPath: Math.abs(across) < CROSSING.safeGap,
      willMeet: closest < CROSSING.safeGap,
      // People would rather finish crossing than turn round.
      escape: onwards > -0.4 ? 1 : -1
    };
  }

  function step(crosser, { across = 0, along = 0 }, dt) {
    crosser.offset = clamp(
      crosser.offset + across * dt,
      -CROSSING.waitOffset,
      CROSSING.waitOffset
    );
    crosser.distance += along * dt;
    const speed = Math.hypot(across, along);
    crosser.travelled += speed * dt;
    crosser.pace = Math.min(CROSSING.maxPace, speed / PEOPLE.maxWalkSpeed);
    if (speed === 0) return;
    const wanted =
      Math.abs(along) > Math.abs(across)
        ? along > 0
          ? 0
          : Math.PI * (Math.sign(crosser.turn) || 1)
        : (-Math.sign(across) * Math.PI) / 2;
    crosser.turn = moveTowards(crosser.turn, wanted, CROSSING.turnRate * dt);
  }

  function chooseNotice({ isDistracted, isBold }) {
    if (isDistracted) return CROSSING.distractedReactionTime;
    return isBold ? CROSSING.boldNotice : CROSSING.carefulNotice;
  }

  function wait(crosser, rickshaw, dt) {
    const fromHome = crosser.home - crosser.distance;
    if (Math.abs(fromHome) > 0.2) {
      // They had to walk round something on the way over.
      step(crosser, { along: Math.sign(fromHome) * crosser.speed }, dt);
      return;
    }
    step(crosser, {}, dt);
    crosser.waitLeft -= dt;
    if (crosser.waitLeft > TURN_BACK_TIME) return;
    const facingRoad = (-crosser.direction * Math.PI) / 2;
    crosser.turn = moveTowards(crosser.turn, facingRoad, CROSSING.turnRate * dt);
    if (crosser.waitLeft > 0) return;
    const notice = chooseNotice(crosser);
    if (!judgeDanger(crosser, rickshaw, notice).willMeet) crosser.isWaiting = false;
  }

  function isBlockedByRickshaw(crosser, rickshaw, across, dt) {
    const next = road.at(crosser.distance, crosser.offset + across * dt);
    const now = seenFrom(rickshaw, road.at(crosser.distance, crosser.offset));
    const then = seenFrom(rickshaw, next);
    const isCloser = Math.abs(then.across) < Math.abs(now.across);
    return isCloser && isTouching(then, BODY_ROOM + 0.15);
  }

  function cross(crosser, rickshaw, dt) {
    const danger = judgeDanger(
      crosser,
      rickshaw,
      crosser.isDistracted ? CROSSING.distractedReactionTime : CROSSING.reactionTime
    );
    let across = crosser.direction * crosser.speed;
    if (danger.isInPath) {
      across = crosser.direction * danger.escape * CROSSING.hurrySpeed;
    } else if (danger.willMeet) {
      across = 0;
    }
    if (across !== 0 && isBlockedByRickshaw(crosser, rickshaw, across, dt)) {
      const away = crosser.distance < rickshaw.roadDistance ? -1 : 1;
      step(crosser, { along: away * crosser.speed }, dt);
    } else {
      step(crosser, { across }, dt);
    }
    if (crosser.offset * crosser.direction < CROSSING.waitOffset) return;
    crosser.isWaiting = true;
    crosser.waitLeft = lerp(CROSSING.minWait, CROSSING.maxWait, crosser.random());
    crosser.direction *= -1;
  }

  function knockOver(crosser, rickshaw, across) {
    const side = Math.sign(across) || 1;
    const speed = rickshaw.speed * CROSSING.throwShare;
    crosser.fallenFor = 0;
    crosser.pace = 0;
    // Thrown forwards and out to the side, so the rickshaw does not run over them.
    crosser.thrown = {
      x: rickshaw.forward.x * rickshaw.travel * speed + rickshaw.right.x * side * speed,
      z: rickshaw.forward.z * rickshaw.travel * speed + rickshaw.right.z * side * speed
    };
    onKnockdown();
  }

  function lieOnRoad(crosser, dt) {
    crosser.fallenFor += dt;
    const sliding = 1 - crosser.fallenFor / (CROSSING.fallTime * 2);
    if (sliding > 0) {
      const { x, z } = road.at(crosser.distance, crosser.offset);
      const { distance, offset } = road.nearest(
        x + crosser.thrown.x * sliding * dt,
        z + crosser.thrown.z * sliding * dt
      );
      crosser.distance = distance;
      crosser.offset = clamp(offset, -CROSSING.waitOffset, CROSSING.waitOffset);
    }
    const { fallTime, lyingTime, getUpTime } = CROSSING;
    if (crosser.fallenFor > fallTime + lyingTime + getUpTime) crosser.fallenFor = null;
  }

  // Someone the rickshaw reaches is knocked over at speed, or nudged aside when it is slow.
  function meetRickshaw(crosser, rickshaw) {
    const place = road.at(crosser.distance, crosser.offset);
    const seen = seenFrom(rickshaw, place);
    if (!isTouching(seen, BODY_ROOM)) return;
    if (crosser.fallenFor === null && rickshaw.speed > CROSSING.knockdownSpeed) {
      knockOver(crosser, rickshaw, seen.across);
    }
    const side = Math.sign(seen.across) || 1;
    const push = RICKSHAW.halfWidth + BODY_ROOM - Math.abs(seen.across);
    const { distance, offset } = road.nearest(
      place.x + rickshaw.right.x * side * push,
      place.z + rickshaw.right.z * side * push
    );
    Object.assign(crosser, { distance, offset });
  }

  function update(rickshawState, dt) {
    const rickshaw = describeRickshaw(road, rickshawState);
    for (const crosser of crossers) {
      if (crosser.fallenFor !== null) lieOnRoad(crosser, dt);
      else if (crosser.isWaiting) wait(crosser, rickshaw, dt);
      else cross(crosser, rickshaw, dt);
      meetRickshaw(crosser, rickshaw);
    }
  }

  // How far over they are: 0 standing, 1 flat on the road.
  function getLean(fallenFor) {
    if (fallenFor === null) return 0;
    const { fallTime, lyingTime, getUpTime } = CROSSING;
    const gettingUp = (fallenFor - fallTime - lyingTime) / getUpTime;
    return clamp(Math.min(fallenFor / fallTime, 1 - gettingUp), 0, 1);
  }

  function getPlacement({ distance, offset, turn, fallenFor }) {
    const { x, z, yaw } = road.at(distance, offset);
    return { x, z, yaw: yaw + turn, lean: getLean(fallenFor) };
  }

  return { crossers, update, getPlacement };
}
