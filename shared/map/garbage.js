import { GARBAGE, STREET } from '../config.js';
import { isCleanFront } from './cleanPlaces.js';
import { CAMPUSES, HEDGE_ZONES } from './fcRoadPlaces.js';
import { isInOpening } from './kerbs.js';
import { signedOffset } from './streetLayout.js';

const SIDES = ['west', 'east'];
const SEARCH_STEP = 0.5;
// Metres along the road between a heap and other things on the footpath.
const ROOM = { trees: 1.5, lamps: 1.1, signals: 2, stalls: 2.3 };
const MOUTH_ROOM = 1.2;
const CROSSING_ROOM = 3.5;
// Street name boards stand on two posts just before a lane.
const BOARD_ROOM = 3.4;
const HEAP_ROOM = 12;
const LANE_HEAP = { behindBarricade: 1.6, fromKerb: 0.75 };

// Where people have agreed to throw their garbage, in metres along FC Road: lane corners and lamp
// posts, far from every famous place. One more lies below the wall with the pati. `hasSign` asks them not to, and `hasBin` has a full bin.
const HEAP_PLACES = [
  { side: 'west', distance: 46, hasBin: true },
  { side: 'west', distance: 270, hasSign: true },
  { side: 'east', distance: 438, hasBin: true },
  { side: 'west', distance: 466 },
  { side: 'east', distance: 651 },
  { side: 'east', distance: 750, hasBin: true },
  { side: 'east', distance: 820, hasSign: true }
];

// Lanes with a heap behind the barricades that close them.
const LANES_WITH_HEAP = ['Aravind Ranade Path', 'Sudhabhau Kelkar Path'];

// Whether something can stand here on the footpath without being in anyone's way.
function isFree(map, side, distance) {
  const { layout, kerbs, crossings } = map;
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
    !isCleanFront(side, distance) &&
    crossings.every((crossing) => Math.abs(crossing - distance) > CROSSING_ROOM) &&
    distance > STREET.startDistance + 2 &&
    distance < STREET.endDistance - 2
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
function placeLaneHeaps(lanes) {
  return LANES_WITH_HEAP.flatMap((name) => {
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
function placeWall(road) {
  const { side, distance, offset, turn, width, thickness, returnLength } = GARBAGE.wall;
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
// has { side, distance, x, z, yaw }, but `side` and `distance` are null for a heap in a lane.
export function placeGarbage(map) {
  const wall = placeWall(map.road);
  const ordinaryHeaps = HEAP_PLACES.flatMap(({ side, distance, ...look }) => {
    const place = findPlace(map, side, distance);
    return place ? [{ ...place, ...look }] : [];
  });
  const heaps = [placeWallHeap(wall), ...ordinaryHeaps];
  const isAwayFromHeaps = (side) => (distance) =>
    heaps.every(
      (heap) => heap.side !== side || Math.abs(heap.distance - distance) > HEAP_ROOM
    );
  // Colleges look after their own walls and hedges.
  const isMunicipal = (side) => (distance) =>
    [...CAMPUSES, ...HEDGE_ZONES].every(
      (zone) => zone.side !== side || distance < zone.from || distance > zone.to
    );
  const bins = SIDES.flatMap((side, i) => {
    const places = [];
    const start = STREET.startDistance + GARBAGE.binSpacing * (0.4 + i / 2);
    for (let wanted = start; wanted < STREET.endDistance; wanted += GARBAGE.binSpacing) {
      const place = findPlace(
        map,
        side,
        wanted,
        (distance) => isAwayFromHeaps(side)(distance) && isMunicipal(side)(distance)
      );
      if (place) places.push(place);
    }
    return places;
  });
  return { heaps: [...heaps, ...placeLaneHeaps(map.lanes)], bins, wall };
}
