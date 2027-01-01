import { RICKSHAW } from '../config.js';
import { getPlayerSize } from '../playerSize.js';

// The rickshaw's own directions, and how it is moving along them.
export function describeRickshaw(road, state) {
  const { x, z, yaw, speed = 0 } = state;
  const { distance, offset } = road.nearest(x, z);
  return {
    ...getPlayerSize(state),
    x,
    z,
    speed: Math.abs(speed),
    travel: speed < 0 ? -1 : 1,
    forward: { x: -Math.sin(yaw), z: -Math.cos(yaw) },
    right: { x: Math.cos(yaw), z: -Math.sin(yaw) },
    roadDistance: distance,
    roadOffset: offset
  };
}

// How far in front of the rickshaw and to its right a place is.
export function seenFrom(rickshaw, { x, z }) {
  const dx = x - rickshaw.x;
  const dz = z - rickshaw.z;
  return {
    ahead: dx * rickshaw.forward.x + dz * rickshaw.forward.z,
    across: dx * rickshaw.right.x + dz * rickshaw.right.z
  };
}

// Whether something seen from the rickshaw is less than `room` metres from its sides.
export function isTouching(
  { ahead, across },
  room,
  { halfWidth, halfLength } = RICKSHAW
) {
  return Math.abs(ahead) < halfLength + room && Math.abs(across) < halfWidth + room;
}

// How many metres something seen from the rickshaw is away from its sides, and 0 inside.
export function getGap({ ahead, across }, { halfWidth, halfLength }) {
  return Math.hypot(
    Math.max(0, Math.abs(ahead) - halfLength),
    Math.max(0, Math.abs(across) - halfWidth)
  );
}

// Whether two rickshaws stand so close that nobody fits between them.
function isNoWayBetween(rickshaw, other, bodyRoom) {
  return (
    Math.abs(rickshaw.roadDistance - other.roadDistance) <
      rickshaw.halfLength + other.halfLength + 2 * bodyRoom &&
    Math.abs(rickshaw.roadOffset - other.roadOffset) <
      rickshaw.halfWidth + other.halfWidth + 2 * bodyRoom
  );
}

// Where along the road the middle is of the row of rickshaws that `rickshaw` stands in. Someone
// who walks away from there gets round all of them, instead of back and forth between two.
export function findRowMiddle(rickshaw, rickshaws, bodyRoom) {
  const row = new Set([rickshaw]);
  // A set also visits what is added on the way.
  for (const member of row) {
    for (const other of rickshaws) {
      if (isNoWayBetween(member, other, bodyRoom)) row.add(other);
    }
  }
  const distances = [...row].map(({ roadDistance }) => roadDistance);
  return (Math.min(...distances) + Math.max(...distances)) / 2;
}
