import {
  BUS_SHELTER,
  BUS_STOP,
  GARBAGE,
  PAAN_STALL,
  SPEED_BREAKERS,
  STREET
} from '../config.js';
import { lerp } from '../math.js';
import { createRandom } from '../random.js';
import { parkCars } from './carParking.js';
import { placeBusStops } from './busStops.js';
import { createLaneParking } from './laneParking.js';
import { isInOpening, moveOutOfOpening } from './kerbs.js';
import { findLaneOpenings } from './lanes.js';
import { parkScooters } from './scooterParking.js';
import { isOnBreaker } from './speedBreakers.js';
import { dressTrees, findTreeGaps } from './treeGaps.js';

const SEED = 411004;
const SCOOTER_SEED = 1212;
const CAR_SEED = 3434;
const SIDES = ['west', 'east'];
const PARKING_OFFSET = 5.45;
const KERB_OFFSET = STREET.roadHalfWidth + 0.55;
export const HEDGE_LENGTH = 2;
// Radius of a street tree's trunk at scale 1, just above its spreading foot.
export const TREE_TRUNK_RADIUS = 0.4;
const TREE_SCALE = { min: 0.85, max: 1.15 };
const TREE_OFFSET = 7.3;
// Metres of kerb that each thing keeps free beside the corner of a lane. Posts and trees move
// there, but only if no other tree stands within `treeGap`. Everything else is left out.
const CORNER_ROOM = {
  post: 0.6,
  tree: 0.9,
  car: 2.2,
  scooter: 1,
  hedge: 1.2,
  stall: 1.6
};
const TREE_GAP = 6;
// More room for parked vehicles before a corner, because a row of them would hide the lane from
// drivers coming up the one-way road.
const VIEW_ROOM = 4;
// Striped posts stand this far beside the corner.
const CORNER_POST_ROOM = 0.35;
// Metres without a tree before and after the middle of what it would hide. The signs of ordinary
// buildings show below the crowns, so only trunks matter there. Billboards are as high as crowns.
const TREE_ROOM = {
  ownBuilding: { before: 10, after: 5 },
  shop: { before: 5, after: 5 },
  billboard: { before: 24, after: 12 },
  gate: { before: 22, after: 6 },
  signal: { before: 14, after: 2 }
};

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
    let distance = road.start + random() * maxGap;
    while (distance < road.end) {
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
export function createStreetLayout({
  road,
  lanes,
  kerbs,
  speedBreakers,
  crossings,
  places
}) {
  const { shops, billboards, campuses, stallZones, hedgeZones, carZones, patiWall } =
    places;
  const paanStalls = places.paanStalls.map(({ side, distance }) => ({
    side,
    distance,
    ...road.at(distance, signedOffset(side, PAAN_STALL.offset))
  }));
  const random = createRandom(SEED);
  const { openings, mouths } = findLaneOpenings(lanes, road);
  const laneParking = createLaneParking(lanes);

  function isClear(side, distance, margin) {
    const isNear = ({ from, to }) => distance > from - margin && distance < to + margin;
    const isNearCrossing = crossings.some(
      (crossing) => Math.abs(crossing - distance) < margin + 2
    );
    const isNearGate = campuses.some(
      (campus) => campus.side === side && Math.abs(campus.gate - distance) < margin + 5
    );
    return !openings[side].some(isNear) && !isNearCrossing && !isNearGate;
  }

  function isInZone(zones, side, distance) {
    return zones.some((zone) => zone.side === side && isInside(distance, zone));
  }

  // Keeps trees from hiding the famous signs, and billboards from drivers coming towards them.
  function hidesSign(side, distance) {
    return (
      shops.some((shop) => isCloseTo(shop, side, distance, { before: 10, after: 5 })) ||
      billboards.some((board) =>
        isCloseTo(board, side, distance, { before: 20, after: 5 })
      )
    );
  }

  function canPark(side, distance) {
    return (
      !isInZone(hedgeZones, side, distance) &&
      isClear(side, distance, 3) &&
      Math.abs(distance - road.spawn) > 14
    );
  }

  const isCloseTo = (sign, side, distance, { before, after }) =>
    sign.side === side &&
    distance > sign.distance - before &&
    distance < sign.distance + after;

  function hidesBillboard({ side, distance }) {
    return billboards.some((board) =>
      isCloseTo(board, side, distance, TREE_ROOM.billboard)
    );
  }

  // Whether another tree may stand between those that were scattered.
  function canAddTree(side, distance) {
    const hidesShop = shops.some((shop) => {
      const room = shop.hasOwnBuilding ? TREE_ROOM.ownBuilding : TREE_ROOM.shop;
      return isCloseTo(shop, side, distance, room);
    });
    const hidesGate = campuses.some((campus) =>
      isCloseTo(
        { side: campus.side, distance: campus.gate },
        side,
        distance,
        TREE_ROOM.gate
      )
    );
    const hidesSignal = road.signals.some((signal) =>
      isCloseTo({ side, distance: signal }, side, distance, TREE_ROOM.signal)
    );
    return (
      isClear(side, distance, 1) &&
      !hidesGate &&
      !hidesSignal &&
      !hidesShop &&
      !hidesBillboard({ side, distance })
    );
  }

  const scatteredTrees = scatter({
    road,
    random,
    offset: TREE_OFFSET,
    minGap: 10,
    maxGap: 17,
    isAllowed: (side, distance) =>
      isClear(side, distance, 1) && !hidesSign(side, distance)
  }).filter((tree) => !hidesBillboard(tree));
  const addedTrees = dressTrees(
    SIDES.flatMap((side) =>
      findTreeGaps({
        distances: scatteredTrees
          .filter((tree) => tree.side === side)
          .map(({ distance }) => distance),
        from: road.start,
        to: road.end,
        isAllowed: (distance) => canAddTree(side, distance)
      }).map((distance) => ({
        side,
        distance,
        ...road.at(distance, signedOffset(side, TREE_OFFSET))
      }))
    )
  );
  // Neighbours follow each other, so that they do not get the same shape.
  const trees = SIDES.flatMap((side) =>
    [...scatteredTrees, ...addedTrees]
      .filter((tree) => tree.side === side)
      .sort((one, other) => one.distance - other.distance)
  ).map((tree) => ({
    ...tree,
    scale: lerp(TREE_SCALE.min, TREE_SCALE.max, tree.size)
  }));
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
      isInZone(stallZones, side, distance) && isClear(side, distance, 2)
  });
  const scooterRandom = createRandom(SCOOTER_SEED);
  const parkedScooters = SIDES.flatMap((side) =>
    parkScooters({
      placeAt: road.at,
      from: road.start,
      to: road.end,
      offset: signedOffset(side, PARKING_OFFSET),
      random: scooterRandom,
      allowsDoubleParking: true,
      // Long sine waves leave stretches of free kerb between the rows.
      isFree: (place, distance) =>
        Math.sin(distance / 11 + (side === 'east' ? 2 : 0)) > -0.45 &&
        !isInZone(carZones, side, distance) &&
        canPark(side, distance)
    })
  );
  const carRandom = createRandom(CAR_SEED);
  const parkedCars = SIDES.flatMap((side) =>
    parkCars({
      placeAt: road.at,
      from: road.start,
      to: road.end,
      offset: signedOffset(side, PARKING_OFFSET),
      random: carRandom,
      allowsKerbClimbing: true,
      isFree: (place, distance) =>
        isInZone(carZones, side, distance) && canPark(side, distance)
    })
  );
  const hedges = scatter({
    road,
    random,
    offset: KERB_OFFSET,
    minGap: HEDGE_LENGTH,
    maxGap: HEDGE_LENGTH,
    isAllowed: (side, distance) =>
      isInZone(hedgeZones, side, distance) && isClear(side, distance, 1)
  });
  const signals = road.signals.flatMap((distance) =>
    SIDES.map((side) => ({
      side,
      distance,
      ...road.at(distance, signedOffset(side, KERB_OFFSET))
    }))
  );

  // Left out afterwards, so that everyone else stays parked where they are.
  const isOffBreakers = ({ x, z }) =>
    !isOnBreaker(speedBreakers, x, z, SPEED_BREAKERS.parkingRoom);

  // The corners of lanes are cleared last too, for the same reason.
  const isOffCorners =
    (room, viewRoom = 0) =>
    ({ side, distance }) =>
      !isInOpening(kerbs.openings, side, distance, room) &&
      !isInOpening(kerbs.openings, side, distance + viewRoom, room);

  // Moves what stands in a corner along the kerb, or leaves it out if there is no place.
  function clearCorners(items, offset, room) {
    return items.flatMap((item) => {
      if (isOffCorners(room)(item)) return [item];
      const distance = moveOutOfOpening(kerbs.openings, item.side, item.distance, room);
      if (distance === null) return [];
      return [
        { ...item, distance, ...road.at(distance, signedOffset(item.side, offset)) }
      ];
    });
  }

  const treesOffCorners = trees.filter(isOffCorners(CORNER_ROOM.tree));
  const movedTrees = clearCorners(
    trees.filter((tree) => !treesOffCorners.includes(tree)),
    TREE_OFFSET,
    CORNER_ROOM.tree
  ).filter(({ x, z }) =>
    treesOffCorners.every((tree) => Math.hypot(tree.x - x, tree.z - z) > TREE_GAP)
  );

  const cornerPosts = SIDES.flatMap((side) =>
    kerbs.openings[side].flatMap(({ from, to }) =>
      [from - CORNER_POST_ROOM, to + CORNER_POST_ROOM].map((distance) => ({
        side,
        distance,
        ...road.at(distance, signedOffset(side, KERB_OFFSET))
      }))
    )
  );

  const { view, heapView, lampBefore } = GARBAGE.wall;

  // Whether something stands in front of the wall with the Puneri pati, or of its heap.
  function hidesPati({ side, distance }, room) {
    return patiWall !== null && isCloseTo(patiWall, side, distance, room);
  }

  // Drivers can read the pati after dark by this one.
  function createPatiLamps() {
    if (!patiWall) return [];
    const { side } = patiWall;
    const distance = patiWall.distance - lampBefore;
    const place = road.at(distance, signedOffset(side, KERB_OFFSET));
    return [{ side, distance, size: 0.5, variant: 0.3, ...place }];
  }

  // Leaves out what would stand in a paan stall, or in the way of an auto that stops at it. What stands in a side lane
  // has no distance along the road.
  function clearPaanStalls(items, room) {
    return items.filter(({ side, distance, x, z }) =>
      paanStalls.every((stall) =>
        side === undefined || distance === undefined
          ? Math.hypot(stall.x - x, stall.z - z) > room
          : side !== stall.side || Math.abs(stall.distance - distance) > room
      )
    );
  }

  // Whether something stands in the kerb that a bus stop keeps free, `room` metres { before, after } its middle.
  function isAtBusStop({ side, distance }, room) {
    return (
      distance !== undefined &&
      places.busStops.some((stop) => isCloseTo(stop, side, distance, room))
    );
  }

  const layout = {
    cornerPosts,
    openings,
    mouths,
    // Gaps in the kerb, which are wider than the lanes because of the rounded corners.
    kerbOpenings: kerbs.openings,
    trees: [...treesOffCorners, ...movedTrees].filter((tree) => !hidesPati(tree, view)),
    lamps: [...clearCorners(lamps, KERB_OFFSET, CORNER_ROOM.post), ...createPatiLamps()],
    stalls: stalls.filter(isOffCorners(CORNER_ROOM.stall)),
    parkedScooters: [
      ...parkedScooters.filter(isOffCorners(CORNER_ROOM.scooter, VIEW_ROOM)),
      ...laneParking.scooters
    ].filter(isOffBreakers),
    parkedCars: [
      ...parkedCars.filter(isOffCorners(CORNER_ROOM.car, VIEW_ROOM)),
      ...laneParking.cars
    ].filter(isOffBreakers),
    hedges: hedges
      .filter(isOffCorners(CORNER_ROOM.hedge))
      .filter((hedge) => !hidesPati(hedge, heapView)),
    signals: clearCorners(signals, KERB_OFFSET, CORNER_ROOM.post)
  };
  for (const [kind, room] of Object.entries(PAAN_STALL.rooms))
    layout[kind] = clearPaanStalls(layout[kind], room);
  for (const kind of ['parkedScooters', 'parkedCars'])
    layout[kind] = layout[kind].filter((item) => !isAtBusStop(item, BUS_STOP.kerb));
  layout.hedges = layout.hedges.filter((hedge) => !isAtBusStop(hedge, BUS_STOP.hedge));
  // And what would stand in the shelter.
  for (const [kind, room] of Object.entries(BUS_SHELTER.rooms))
    layout[kind] = layout[kind].filter(
      (item) => !isAtBusStop(item, { before: room, after: room })
    );
  return { ...layout, paanStalls, busStops: placeBusStops(places.busStops, road) };
}
