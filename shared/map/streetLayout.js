import { SPEED_BREAKERS, STREET } from '../config.js';
import { createRandom } from '../random.js';
import { parkCars } from './carParking.js';
import { createLaneParking } from './laneParking.js';
import { findLaneOpenings } from './lanes.js';
import {
  BILLBOARDS,
  CAMPUSES,
  CAR_ZONES,
  HEDGE_ZONES,
  SHOPS,
  SIGNAL_DISTANCES,
  STALL_ZONES
} from './fcRoadPlaces.js';
import { parkScooters } from './scooterParking.js';
import { isOnBreaker } from './speedBreakers.js';

const SEED = 411004;
const SCOOTER_SEED = 1212;
const CAR_SEED = 3434;
const SIDES = ['west', 'east'];
const PARKING_OFFSET = 5.45;
const KERB_OFFSET = STREET.roadHalfWidth + 0.55;
export const HEDGE_LENGTH = 2;

export function signedOffset(side, offset) {
  return side === 'east' ? offset : -offset;
}

function isInside(distance, { from, to }) {
  return distance >= from && distance <= to;
}

export function invertRanges(ranges, from, to) {
  const gaps = [];
  let start = from;
  for (const range of ranges) {
    const end = Math.min(range.from, to);
    if (end > start) gaps.push({ from: start, to: end });
    start = Math.max(start, range.to);
  }
  if (start < to) gaps.push({ from: start, to });
  return gaps;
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
export function createStreetLayout(map, road, lanes, speedBreakers) {
  const random = createRandom(SEED);
  const { openings, mouths } = findLaneOpenings(lanes, road);
  const laneParking = createLaneParking(lanes);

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
      SHOPS.some((shop) => isNear(shop, 10, 5)) ||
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
  const scooterRandom = createRandom(SCOOTER_SEED);
  const parkedScooters = SIDES.flatMap((side) =>
    parkScooters({
      placeAt: road.at,
      from: STREET.startDistance,
      to: STREET.endDistance,
      offset: signedOffset(side, PARKING_OFFSET),
      random: scooterRandom,
      allowsDoubleParking: true,
      // Long sine waves leave stretches of free kerb between the rows.
      isFree: (place, distance) =>
        Math.sin(distance / 11 + (side === 'east' ? 2 : 0)) > -0.45 &&
        !isInZone(CAR_ZONES, side, distance) &&
        canPark(side, distance)
    })
  );
  const carRandom = createRandom(CAR_SEED);
  const parkedCars = SIDES.flatMap((side) =>
    parkCars({
      placeAt: road.at,
      from: STREET.startDistance,
      to: STREET.endDistance,
      offset: signedOffset(side, PARKING_OFFSET),
      random: carRandom,
      allowsKerbClimbing: true,
      isFree: (place, distance) =>
        isInZone(CAR_ZONES, side, distance) && canPark(side, distance)
    })
  );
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

  // Left out afterwards, so that everyone else stays parked where they are.
  const isOffBreakers = ({ x, z }) =>
    !isOnBreaker(speedBreakers, x, z, SPEED_BREAKERS.parkingRoom);

  return {
    openings,
    mouths,
    trees,
    lamps,
    stalls,
    parkedScooters: [...parkedScooters, ...laneParking.scooters].filter(isOffBreakers),
    parkedCars: [...parkedCars, ...laneParking.cars].filter(isOffBreakers),
    hedges,
    signals
  };
}
