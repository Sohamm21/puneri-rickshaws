import { PEOPLE } from '../config.js';
import { isInOpening } from '../street/kerbs.js';

const { crossing: CROSSING } = PEOPLE;
const SPREAD = 0.9;
// How far from a zebra crossing people walk to avoid waiting in a lane, in metres.
const MOST_DETOUR = 12;
// Metres from the middle of a body to its side, with a little to spare.
export const BODY_ROOM = 0.35;
// How much of the road's length each thing beside the kerb blocks, either side of its middle.
const OBSTACLE_REACH = {
  parkedCars: 2.6,
  parkedScooters: 1.2,
  hedges: 1.5,
  stalls: 1.8,
  paanStalls: 2,
  busStops: 2.8,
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

// Where people cross at the zebra crossings, a few beside each other.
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

// Where people cross between the zebra crossings.
function placeJaywalkers(road, layout, random) {
  const places = [];
  let distance = road.start + CROSSING.jaywalkerSpacing / 2;
  while (distance < road.end - 5) {
    if (isCrossable(layout, distance)) {
      places.push(distance);
      distance += CROSSING.jaywalkerSpacing * (0.6 + random() * 0.8);
    } else {
      distance += 1;
    }
  }
  return places;
}

// Where along the road everyone crosses, always in the same order for the same `random`.
export function placeCrossers(road, layout, crossings, random) {
  return [
    ...placeOnZebras(layout, crossings, random).map((home) => ({ home, isBold: false })),
    ...placeJaywalkers(road, layout, random).map((home) => ({ home, isBold: true }))
  ];
}
