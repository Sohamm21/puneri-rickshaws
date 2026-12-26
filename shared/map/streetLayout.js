import { STREET } from '../config.js';
import { createRandom } from '../random.js';
import {
  BILLBOARDS,
  CAMPUSES,
  CAR_ZONES,
  HEDGE_ZONES,
  SHOPS,
  SIGNAL_DISTANCES,
  STALL_ZONES
} from './fcRoadPlaces.js';

const SEED = 411004;
const SIDES = ['west', 'east'];
const SIDE_STREET_CLEARANCE = 1.5;
const PARKING_OFFSET = 5.45;
const KERB_OFFSET = STREET.roadHalfWidth + 0.55;
export const HEDGE_LENGTH = 2;

export function signedOffset(side, offset) {
  return side === 'east' ? offset : -offset;
}

function isInside(distance, { from, to }) {
  return distance >= from && distance <= to;
}

function mergeRanges(ranges) {
  const merged = [];
  for (const range of [...ranges].sort((a, b) => a.from - b.from)) {
    const previous = merged.at(-1);
    if (previous && range.from <= previous.to) {
      previous.to = Math.max(previous.to, range.to);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

export function invertRanges(ranges, from, to) {
  const gaps = [];
  let start = from;
  for (const range of ranges) {
    if (range.from > start) gaps.push({ from: start, to: Math.min(range.from, to) });
    start = Math.max(start, range.to);
  }
  if (start < to) gaps.push({ from: start, to });
  return gaps;
}

// Where side streets cut through the footpath.
function createOpenings(sideStreets, side) {
  const halfWidth = STREET.sideStreetWidth / 2 + SIDE_STREET_CLEARANCE;
  return mergeRanges(
    sideStreets
      .filter((street) => street.side === side)
      .map(({ distance }) => ({ from: distance - halfWidth, to: distance + halfWidth }))
  );
}

// Puts items along both footpaths at uneven gaps, skipping spots that `isAllowed` rejects.
function scatter({ road, random, offset, minGap, maxGap, isAllowed }) {
  return SIDES.flatMap((side) => {
    const items = [];
    let distance = STREET.startDistance + random() * maxGap;
    while (distance < STREET.endDistance) {
      if (isAllowed(side, distance)) {
        items.push({
          side,
          distance,
          size: random(),
          variant: random(),
          ...road.at(distance, signedOffset(side, offset))
        });
      }
      distance += minGap + random() * (maxGap - minGap);
    }
    return items;
  });
}

// Decides where everything on the street stands. Used for both drawing and collisions.
export function createStreetLayout(map, road) {
  const random = createRandom(SEED);
  const openings = {
    west: createOpenings(map.sideStreets, 'west'),
    east: createOpenings(map.sideStreets, 'east')
  };

  function isClear(side, distance, margin) {
    const isNear = ({ from, to }) => distance > from - margin && distance < to + margin;
    const isNearCrossing = map.crossings.some(
      (crossing) => Math.abs(crossing - distance) < margin + 2
    );
    const isNearGate = CAMPUSES.some(
      (campus) => campus.side === side && Math.abs(campus.gate - distance) < margin + 5
    );
    return !openings[side].some(isNear) && !isNearCrossing && !isNearGate;
  }

  function isInZone(zones, side, distance) {
    return zones.some((zone) => zone.side === side && isInside(distance, zone));
  }

  // Keeps trees from hiding the famous signs, and billboards from drivers coming towards them.
  function hidesSign(side, distance) {
    const isNear = (sign, before, after) =>
      sign.side === side &&
      distance > sign.distance - before &&
      distance < sign.distance + after;
    return (
      SHOPS.some((shop) => isNear(shop, 5, 5)) ||
      BILLBOARDS.some((billboard) => isNear(billboard, 20, 5))
    );
  }

  function canPark(side, distance) {
    return (
      !isInZone(HEDGE_ZONES, side, distance) &&
      isClear(side, distance, 3) &&
      Math.abs(distance - STREET.spawnDistance) > 14
    );
  }

  const trees = scatter({
    road,
    random,
    offset: 7.3,
    minGap: 10,
    maxGap: 17,
    isAllowed: (side, distance) =>
      isClear(side, distance, 1) && !hidesSign(side, distance)
  });
  const lamps = scatter({
    road,
    random,
    offset: KERB_OFFSET,
    minGap: 28,
    maxGap: 34,
    isAllowed: (side, distance) => isClear(side, distance, 1)
  });
  const stalls = scatter({
    road,
    random,
    offset: 8.35,
    minGap: 2.8,
    maxGap: 4.5,
    isAllowed: (side, distance) =>
      isInZone(STALL_ZONES, side, distance) && isClear(side, distance, 2)
  });
  const parkedScooters = scatter({
    road,
    random,
    offset: PARKING_OFFSET,
    minGap: 0.9,
    maxGap: 1.2,
    // Long sine waves leave stretches of free kerb between the rows.
    isAllowed: (side, distance) =>
      Math.sin(distance / 11 + (side === 'east' ? 2 : 0)) > -0.45 &&
      !isInZone(CAR_ZONES, side, distance) &&
      canPark(side, distance)
  });
  const parkedCars = scatter({
    road,
    random,
    offset: PARKING_OFFSET,
    minGap: 5,
    maxGap: 8,
    isAllowed: (side, distance) =>
      isInZone(CAR_ZONES, side, distance) && canPark(side, distance)
  });
  const hedges = scatter({
    road,
    random,
    offset: KERB_OFFSET,
    minGap: HEDGE_LENGTH,
    maxGap: HEDGE_LENGTH,
    isAllowed: (side, distance) =>
      isInZone(HEDGE_ZONES, side, distance) && isClear(side, distance, 1)
  });
  const signals = SIGNAL_DISTANCES.flatMap((distance) =>
    SIDES.map((side) => ({
      side,
      distance,
      ...road.at(distance, signedOffset(side, KERB_OFFSET))
    }))
  );

  return {
    openings,
    trees,
    lamps,
    stalls,
    parkedScooters,
    parkedCars,
    hedges,
    signals
  };
}
