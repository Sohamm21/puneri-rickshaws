import { GARBAGE } from '../config.js';
import { isCleanFront } from './cleanPlaces.js';
import { isInOpening } from './kerbs.js';
import { signedOffset } from './streetLayout.js';

const SIDES = ['west', 'east'];
const SEARCH_STEP = 0.5;
// Metres along the road between a heap and other things on the footpath.
const ROOM = {
  trees: 1.5,
  lamps: 1.1,
  signals: 2,
  stalls: 2.3,
  paanStalls: 3,
  busStops: 4
};
const MOUTH_ROOM = 1.2;
const CROSSING_ROOM = 3.5;
// Street name boards stand on two posts just before a lane.
const BOARD_ROOM = 3.4;
const HEAP_ROOM = 12;
const LANE_HEAP = { behindBarricade: 1.6, fromKerb: 0.75 };

// Whether something can stand here on the footpath without being in anyone's way.
function isFree(map, side, distance) {
  const { road, layout, kerbs, crossings, places } = map;
  const isBlocked = Object.entries(ROOM).some(([kind, room]) =>
    layout[kind].some(
      (thing) => thing.side === side && Math.abs(thing.distance - distance) < room
    )
  );
  const isBeforeLane = kerbs.openings[side].some(
    ({ from }) => distance > from - BOARD_ROOM && distance < from
  );
  return (
    !isBlocked &&
    !isBeforeLane &&
    !isInOpening(kerbs.openings, side, distance, MOUTH_ROOM) &&
    !isCleanFront(places, side, distance) &&
    crossings.every((crossing) => Math.abs(crossing - distance) > CROSSING_ROOM) &&
    distance > road.start + 2 &&
    distance < road.end - 2
  );
}

// The free place on the footpath that is nearest to the one that is wanted, or null. Everything
// faces the road.
function findPlace(map, side, wanted, isAllowed = () => true) {
  for (let moved = 0; moved <= GARBAGE.search; moved += SEARCH_STEP) {
    for (const distance of [wanted + moved, wanted - moved]) {
      if (!isFree(map, side, distance) || !isAllowed(distance)) continue;
      const { x, z, yaw } = map.road.at(distance, signedOffset(side, GARBAGE.offset));
      const turn = side === 'east' ? -Math.PI / 2 : Math.PI / 2;
      return { side, distance, x, z, yaw: yaw + turn };
    }
  }
  return null;
}

// Heaps at the closed ends of lanes, beside the kerb.
function placeLaneHeaps({ lanes, places }) {
  return places.lanesWithHeap.flatMap((name) => {
    const lane = lanes.find((candidate) => candidate.name === name && candidate.end);
    if (!lane) return [];
    const { x, z, yaw } = lane.path.at(
      lane.end + LANE_HEAP.behindBarricade,
      lane.kerbHalfWidth - LANE_HEAP.fromKerb
    );
    return [{ side: null, distance: null, x, z, yaw }];
  });
}

// The wall with the Puneri pati, as { x, z, yaw } of the foot of its painted side, which faces +z.
// `bend` is where the plain piece begins that goes on along the road to `end`, and `outline` goes
// around both, so that nobody walks through them.
function placeWall({ road, places }) {
  const { side, distance } = places.patiWall;
  const { offset, turn, width, thickness, returnLength } = GARBAGE.wall;
  const { x, z, yaw: roadYaw } = road.at(distance, signedOffset(side, offset));
  const towardsRoad = side === 'east' ? -1 : 1;
  const yaw = roadYaw + towardsRoad * (Math.PI / 2 - turn);
  // A place to the right of the middle of the painted side, and behind it.
  const pointAt = (right, behind) => ({
    x: x + right * Math.cos(yaw) - behind * Math.sin(yaw),
    z: z - right * Math.sin(yaw) - behind * Math.cos(yaw)
  });
  const bend = pointAt((towardsRoad * width) / 2, 0);
  const end = {
    x: bend.x - Math.sin(roadYaw) * returnLength,
    z: bend.z - Math.cos(roadYaw) * returnLength
  };
  const start = pointAt((-towardsRoad * width) / 2, 0);
  const back = pointAt((-towardsRoad * width) / 2, thickness);
  const outline = [start, bend, end, back].map((corner) => [corner.x, corner.z]);
  return { side, distance, x, z, yaw, bend, end, outline };
}

// The heap that the pati is about, right below it.
function placeWallHeap({ side, distance, x, z, yaw }) {
  const { heapGap } = GARBAGE.wall;
  return {
    side,
    distance,
    x: x + Math.sin(yaw) * heapGap,
    z: z + Math.cos(yaw) * heapGap,
    yaw
  };
}

// Garbage heaps, municipal litter bins and the wall with the pati, as { heaps, bins, wall }. Each
// has { side, distance, x, z, yaw }, but `side` and `distance` are null for a heap in a lane, and
// `wall` is null on a map without one.
export function placeGarbage(map) {
  const { road, places } = map;
  const wall = places.patiWall && placeWall(map);
  const ordinaryHeaps = places.garbageHeaps.flatMap(({ side, distance, ...look }) => {
    const place = findPlace(map, side, distance);
    return place ? [{ ...place, ...look }] : [];
  });
  const heaps = [...(wall ? [placeWallHeap(wall)] : []), ...ordinaryHeaps];
  const isAwayFromHeaps = (side) => (distance) =>
    heaps.every(
      (heap) => heap.side !== side || Math.abs(heap.distance - distance) > HEAP_ROOM
    );
  // Colleges look after their own walls and hedges.
  const isMunicipal = (side) => (distance) =>
    [...places.campuses, ...places.hedgeZones].every(
      (zone) => zone.side !== side || distance < zone.from || distance > zone.to
    );
  const bins = SIDES.flatMap((side, i) => {
    const found = [];
    const start = road.start + GARBAGE.binSpacing * (0.4 + i / 2);
    for (let wanted = start; wanted < road.end; wanted += GARBAGE.binSpacing) {
      const place = findPlace(
        map,
        side,
        wanted,
        (distance) => isAwayFromHeaps(side)(distance) && isMunicipal(side)(distance)
      );
      if (place) found.push(place);
    }
    return found;
  });
  return { heaps: [...heaps, ...placeLaneHeaps(map)], bins, wall };
}
