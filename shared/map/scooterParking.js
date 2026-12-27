import { clamp } from '../math.js';

// Half a scooter's width and length in metres. Handlebars may reach into a neighbour's space.
export const SCOOTER_FOOTPRINT = { halfWidth: 0.27, halfLength: 0.88 };

const MIN_GAP = 0.6;
const GAP_SPREAD = 0.75;
// Holes in the row, where someone left or nobody could squeeze in.
const HOLE_CHANCE = 0.09;
const HOLE_LENGTH = 2.6;
// Each rider roughly copies the slant of the one before, so the angle wanders along a row.
const SLANT_DRIFT = 0.45;
const SLANT = { start: 0.4, min: -0.3, max: 0.95 };
const CARELESSNESS = 0.55;
const TAIL_FIRST_CHANCE = 0.14;
const ALONG_KERB_CHANCE = 0.06;
const DOUBLE_PARKED_CHANCE = 0.14;
const DOUBLE_PARKED_STEP = 1.2;
const RETRY_STEP = 0.15;

// Directions of a scooter's nose and right-hand side.
function getAxes({ yaw }) {
  return [
    { x: -Math.sin(yaw), z: -Math.cos(yaw) },
    { x: Math.cos(yaw), z: -Math.sin(yaw) }
  ];
}

// Whether two parked scooters would stand inside each other.
export function areScootersTouching(first, second) {
  const { halfWidth, halfLength } = SCOOTER_FOOTPRINT;
  const reachAlong = (scooter, axis) => {
    const [nose, right] = getAxes(scooter);
    return (
      halfLength * Math.abs(nose.x * axis.x + nose.z * axis.z) +
      halfWidth * Math.abs(right.x * axis.x + right.z * axis.z)
    );
  };
  // Two rectangles are apart if there is a gap between them along any of their sides.
  return [...getAxes(first), ...getAxes(second)].every((axis) => {
    const apart = Math.abs((first.x - second.x) * axis.x + (first.z - second.z) * axis.z);
    return apart < reachAlong(first, axis) + reachAlong(second, axis);
  });
}

// Angle from the road's direction to a scooter's nose, before choosing the side of the road.
function chooseTurn(slant, random) {
  if (random() < ALONG_KERB_CHANCE) return (random() - 0.5) * 0.35;
  const isTailFirst = random() < TAIL_FIRST_CHANCE;
  const turn = Math.PI / 2 - slant + (random() - 0.5) * CARELESSNESS;
  return isTailFirst ? turn + Math.PI : turn;
}

// Parks scooters along a kerb the way people really do: at all angles, some tail first, some
// blocking the ones behind. `placeAt(along, offset)` returns { x, z, yaw }; offsets below 0 are
// on the left. `isFree(place, along)` says where parking is allowed.
export function parkScooters({
  placeAt,
  from,
  to,
  offset,
  isFree,
  random,
  allowsDoubleParking = false
}) {
  const direction = Math.sign(offset);
  const side = direction > 0 ? 'east' : 'west';
  const scooters = [];
  let slant = SLANT.start;
  let along = from;

  // Adds a scooter unless something is in the way. Only the last few can be close enough.
  function tryToPark(distance, awayFromMiddle, turn) {
    const place = placeAt(distance, direction * awayFromMiddle);
    const scooter = { ...place, side, distance, yaw: place.yaw - direction * turn };
    const isBlocked = scooters
      .slice(-6)
      .some((other) => areScootersTouching(scooter, other));
    if (isBlocked || !isFree(place, distance)) return false;
    scooters.push({ ...scooter, variant: random(), lean: random() });
    return true;
  }

  while (along < to) {
    if (random() < HOLE_CHANCE) along += random() * HOLE_LENGTH;
    slant = clamp(slant + (random() - 0.5) * SLANT_DRIFT, SLANT.min, SLANT.max);
    const awayFromMiddle = Math.abs(offset) + (random() - 0.5) * 0.4;
    if (!tryToPark(along, awayFromMiddle, chooseTurn(slant, random))) {
      along += RETRY_STEP;
      continue;
    }
    if (allowsDoubleParking && random() < DOUBLE_PARKED_CHANCE) {
      tryToPark(along, awayFromMiddle - DOUBLE_PARKED_STEP, (random() - 0.5) * 0.5);
    }
    along += MIN_GAP + random() * GAP_SPREAD;
  }
  return scooters;
}
