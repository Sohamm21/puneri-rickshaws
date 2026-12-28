import { PEOPLE } from '../../../shared/config.js';
import { signedOffset } from '../../../shared/street/streetLayout.js';
import { lerp, moveTowards } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createStride, takeSteps } from '../../../shared/people/bodyMotion.js';
import { findFrontage, SEARCH_START } from './frontages.js';
import { createLook } from '../../../shared/people/personLook.js';

const SEED = 88;
const SIDES = ['west', 'east'];
const MIN_PATH_LENGTH = 8;
const BODY_ROOM = 0.6;
const BILLBOARD_ROOM = 1.5;

// How far out from the road it is clear, up to the first building.
function getClearOffset({ road, layout, places }, buildings, side, distance) {
  const isCampus = places.campuses.some(
    (campus) => campus.side === side && distance >= campus.from && distance <= campus.to
  );
  const isAtBillboard = places.billboards.some(
    (billboard) =>
      billboard.side === side && Math.abs(billboard.distance - distance) < BILLBOARD_ROOM
  );
  const isAtLane = layout.openings[side].some(
    ({ from, to }) => distance > from - 1 && distance < to + 1
  );
  if (isCampus || isAtBillboard || isAtLane) return 0;
  const frontage = findFrontage(buildings, road, side, distance);
  return frontage ? SEARCH_START + frontage.along : Infinity;
}

// Stretches between the bollards and the shops that are wide enough to walk along.
export function findWalkingPaths(map, buildings) {
  const { start, end } = map.road;
  const paths = [];
  for (const side of SIDES) {
    let from = null;
    for (let distance = start; distance <= end; distance++) {
      const clearOffset = getClearOffset(map, buildings, side, distance);
      const isClear = clearOffset > PEOPLE.southLane + BODY_ROOM && distance < end;
      if (isClear) {
        from ??= distance;
      } else if (from !== null) {
        const to = distance - 1;
        if (to - from >= MIN_PATH_LENGTH) paths.push({ side, from, to });
        from = null;
      }
    }
  }
  return paths;
}

// `turn` is 0 when heading north and PI when heading south.
function createPedestrian(path, distance, canStand, random) {
  const isStanding = canStand && random() < PEOPLE.standingShare;
  return {
    path,
    distance,
    isStanding,
    speed: lerp(PEOPLE.minWalkSpeed, PEOPLE.maxWalkSpeed, random()),
    turn: isStanding ? random() * Math.PI * 2 : random() < 0.5 ? 0 : Math.PI,
    isHeadingNorth: true,
    ...createStride(random() * 10),
    currentSpeed: 0,
    ...createLook(random)
  };
}

// How far from the middle of the road somebody is. They change lanes while they turn round.
function getLane({ isStanding, turn }) {
  if (isStanding) return PEOPLE.standingLane;
  const southward = (1 - Math.cos(turn)) / 2;
  return lerp(PEOPLE.northLane, PEOPLE.southLane, southward);
}

export function createPedestrians(map, buildings) {
  const { road } = map;
  const random = createRandom(SEED);
  const pedestrians = findWalkingPaths(map, buildings).flatMap((path) => {
    const group = [];
    let distance = path.from + random() * PEOPLE.spacing;
    while (distance < path.to) {
      const clearOffset = getClearOffset(map, buildings, path.side, distance);
      const canStand = clearOffset > PEOPLE.standingLane + BODY_ROOM;
      const pedestrian = createPedestrian(path, distance, canStand, random);
      pedestrian.isHeadingNorth = pedestrian.turn === 0;
      group.push(pedestrian);
      distance += PEOPLE.spacing * (0.3 + random() * 1.4);
    }
    return group;
  });
  // Only people on the same path can get in each other's way.
  const groups = Map.groupBy(pedestrians, ({ path }) => path);

  // Nobody walks through the person in front. They slow down to match, or wait right behind.
  function getWalkingSpeed(pedestrian) {
    const direction = pedestrian.isHeadingNorth ? 1 : -1;
    let { speed } = pedestrian;
    for (const other of groups.get(pedestrian.path)) {
      if (other === pedestrian) continue;
      if (Math.abs(getLane(other) - getLane(pedestrian)) >= PEOPLE.bodyWidth) continue;
      const gap = (other.distance - pedestrian.distance) * direction;
      if (gap <= 0 || gap >= PEOPLE.personalSpace) continue;
      const share = gap < PEOPLE.bodyWidth ? 0 : 0.9;
      speed = Math.min(speed, other.currentSpeed * share);
    }
    return speed;
  }

  // Whether the lane that somebody would walk back in is free where they turn round.
  function canTurnRound(pedestrian) {
    const { behind, ahead } = PEOPLE.turnRoom;
    const newDirection = pedestrian.isHeadingNorth ? -1 : 1;
    return groups.get(pedestrian.path).every((other) => {
      if (other === pedestrian) return true;
      if (other.isStanding || other.isHeadingNorth === pedestrian.isHeadingNorth)
        return true;
      const gap = (other.distance - pedestrian.distance) * newDirection;
      return gap < -behind || gap > ahead;
    });
  }

  function walk(pedestrian, dt) {
    const { path, isHeadingNorth } = pedestrian;
    const isAtEnd = isHeadingNorth
      ? pedestrian.distance >= path.to - 1
      : pedestrian.distance <= path.from + 1;
    const isWaiting = isAtEnd && !canTurnRound(pedestrian);
    if (isAtEnd && !isWaiting) pedestrian.isHeadingNorth = !isHeadingNorth;
    const wantedTurn = pedestrian.isHeadingNorth ? 0 : Math.PI;
    pedestrian.turn = moveTowards(pedestrian.turn, wantedTurn, PEOPLE.turnRate * dt);

    const speed = moveTowards(
      pedestrian.currentSpeed,
      isWaiting ? 0 : getWalkingSpeed(pedestrian),
      PEOPLE.acceleration * dt
    );
    pedestrian.currentSpeed = speed;
    pedestrian.distance += speed * Math.cos(pedestrian.turn) * dt;
    takeSteps(pedestrian, speed, dt);
  }

  function update(dt) {
    for (const pedestrian of pedestrians) {
      if (!pedestrian.isStanding) walk(pedestrian, dt);
    }
  }

  function getPlacement(pedestrian) {
    const { path, distance, turn } = pedestrian;
    const { x, z, yaw } = road.at(distance, signedOffset(path.side, getLane(pedestrian)));
    return { x, z, yaw: yaw + turn };
  }

  return { pedestrians, update, getPlacement };
}
