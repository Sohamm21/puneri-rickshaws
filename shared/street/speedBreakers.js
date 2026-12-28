import { SPEED_BREAKERS } from '../config.js';
import { easeBetween } from '../math.js';

function createBreaker({ kind, paint }, place, halfWidth) {
  const { height, bumpLength, bumps, spacing } = SPEED_BREAKERS.kinds[kind];
  return {
    ...place,
    kind,
    paint,
    height,
    halfWidth,
    // From the middle to the foot of the last bump.
    halfLength: ((bumps - 1) * spacing + bumpLength) / 2
  };
}

// Every speed breaker, as { x, z, yaw, kind, paint, height, halfWidth, halfLength }. `distance` is
// how far along the main road it is, or null for one in a side lane, which has `lane` instead.
export function createSpeedBreakers(road, lanes, { roadBreakers, laneBreakers }) {
  const onRoad = roadBreakers.map((place) =>
    createBreaker(
      place,
      { ...road.at(place.distance), distance: place.distance, lane: null },
      SPEED_BREAKERS.halfWidth
    )
  );
  const inLanes = laneBreakers.map((place) => {
    const lane = lanes.find(({ name }) => name === place.name);
    return createBreaker(
      place,
      { ...lane.path.at(place.along), distance: null, lane: lane.name },
      lane.halfWidth - SPEED_BREAKERS.laneEdgeRoom
    );
  });
  return [...onRoad, ...inLanes];
}

// Where a place is as seen from the middle of a breaker, in metres along and across the road.
function seenFrom(breaker, x, z) {
  const dx = x - breaker.x;
  const dz = z - breaker.z;
  const cos = Math.cos(breaker.yaw);
  const sin = Math.sin(breaker.yaw);
  return { along: -dx * sin - dz * cos, across: dx * cos - dz * sin };
}

// The opposite of `seenFrom`: a place in the world from metres along and across a breaker.
export function getBreakerPoint({ x, z, yaw }, along, across) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return { x: x + across * cos - along * sin, z: z - across * sin - along * cos };
}

// Whether a place is on a breaker, or closer than `margin` metres to one.
export function isOnBreaker(breakers, x, z, margin = 0) {
  return breakers.some((breaker) => {
    const { along, across } = seenFrom(breaker, x, z);
    return (
      Math.abs(along) < breaker.halfLength + margin &&
      Math.abs(across) < breaker.halfWidth + margin
    );
  });
}

// Middles of a breaker's bumps, in metres along it. Only rumble strips have more than one.
export function getBumpMiddles({ kind }) {
  const { bumps, spacing } = SPEED_BREAKERS.kinds[kind];
  return Array.from({ length: bumps }, (_, i) => (i - (bumps - 1) / 2) * spacing);
}

// How far a breaker stands above the road at a place on it, in metres.
function getHeightOn(breaker, along, across) {
  const { bumpLength } = SPEED_BREAKERS.kinds[breaker.kind];
  const fromBump = Math.min(
    ...getBumpMiddles(breaker).map((middle) => Math.abs(along - middle))
  );
  // It dies away towards both ends, so that water can run along the kerb.
  const taper = easeBetween(
    0,
    SPEED_BREAKERS.taper,
    breaker.halfWidth - Math.abs(across)
  );
  return breaker.height * taper * easeBetween(bumpLength / 2, 0, fromBump);
}

// How far above the road the top of a speed breaker is at a place. Zero outside all of them.
export function getBreakerHeight(breakers, x, z) {
  for (const breaker of breakers) {
    const { along, across } = seenFrom(breaker, x, z);
    const isInside =
      Math.abs(along) < breaker.halfLength && Math.abs(across) < breaker.halfWidth;
    if (isInside) return getHeightOn(breaker, along, across);
  }
  return 0;
}
