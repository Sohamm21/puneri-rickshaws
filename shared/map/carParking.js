import { areTouching } from './footprint.js';

// Half a car's width and length in metres.
export const CAR_FOOTPRINT = { halfWidth: 0.83, halfLength: 1.92 };

// Most bumpers almost touch, but some drivers leave room that is no use to anyone.
const TIGHT_GAP = { least: 0.2, spread: 0.6 };
const WASTED_GAP = { chance: 0.25, spread: 2.4 };
const RETRY_STEP = 0.3;
const CROOKEDNESS = 0.14;
const VERY_CROOKED = { chance: 0.16, least: 0.12, spread: 0.12 };
const WRONG_WAY_CHANCE = 0.2;
const OFFSET_SPREAD = 0.3;
// Metres further from the road when two wheels are up on the footpath.
const KERB_CLIMB = { chance: 0.22, shift: 0.42 };

// Radians off straight. A few drivers just leave the car where it stopped.
function chooseAngle(random) {
  if (random() >= VERY_CROOKED.chance) return (random() - 0.5) * CROOKEDNESS;
  const angle = VERY_CROOKED.least + random() * VERY_CROOKED.spread;
  return random() < 0.5 ? angle : -angle;
}

// Parks cars along a kerb, bumper to bumper and mostly crooked. `placeAt(along, offset)` returns
// { x, z, yaw }; offsets below 0 are on the left. `isFree(place, along)` says where parking is
// allowed. Cars with `kerbSide` 1 or -1 have the wheels on their right or left on the footpath.
export function parkCars({
  placeAt,
  from,
  to,
  offset,
  isFree,
  random,
  allowsKerbClimbing = false
}) {
  const direction = Math.sign(offset);
  const cars = [];
  let along = from;
  while (along < to) {
    const isClimbing = allowsKerbClimbing && random() < KERB_CLIMB.chance;
    const isWrongWay = random() < WRONG_WAY_CHANCE;
    const awayFromMiddle = isClimbing
      ? Math.abs(offset) + KERB_CLIMB.shift
      : Math.abs(offset) + (random() - 0.5) * OFFSET_SPREAD;
    const place = placeAt(along, direction * awayFromMiddle);
    // Two wheels on a kerb only works more or less parallel to it.
    const angle = isClimbing ? (random() - 0.5) * 0.04 : chooseAngle(random);
    const car = {
      ...place,
      side: direction > 0 ? 'east' : 'west',
      distance: along,
      yaw: place.yaw + angle + (isWrongWay ? Math.PI : 0),
      kerbSide: isClimbing ? direction * (isWrongWay ? -1 : 1) : 0
    };
    const previous = cars.at(-1);
    const isBlocked = previous && areTouching(car, previous, CAR_FOOTPRINT);
    if (isBlocked || !isFree(place, along)) {
      along += RETRY_STEP;
      continue;
    }
    cars.push({ ...car, variant: random() });
    along += CAR_FOOTPRINT.halfLength * 2 + TIGHT_GAP.least + random() * TIGHT_GAP.spread;
    if (random() < WASTED_GAP.chance) along += random() * WASTED_GAP.spread;
  }
  return cars;
}
