import { ANIMALS, STREET } from '../config.js';
import { findKerbSpots } from '../match/kerbSpots.js';
import { isCrossable } from '../people/crosserPlaces.js';
import { createRandom } from '../random.js';
import { placeGarbage } from './garbage.js';
import { isInOpening } from './kerbs.js';
import { placeStallPeople } from './stallPeople.js';
import { signedOffset } from './streetLayout.js';

const { dog: DOG, cow: COW } = ANIMALS;
const SEED = 909;
const SIDES = ['west', 'east'];

// Whether every one of `things` is further than `room` metres from a place.
const isFree = (things, { x, z }, room) =>
  things.every((thing) => Math.hypot(thing.x - x, thing.z - z) > room);

// Sleeping dogs on the footpath, well apart from each other and beside the line of bollards.
function placeDogs(map, spots, random) {
  const { road, layout, kerbs, crossings } = map;
  const { heaps, bins } = placeGarbage(map);
  const people = placeStallPeople(map);
  const dogs = [];
  for (let i = 0; i < DOG.count; i++) {
    const side = SIDES[i % SIDES.length];
    const from = road.start + ((i + 0.5) / DOG.count) * (road.end - road.start);
    for (let along = 0; along < DOG.search; along++) {
      const distance = from + along;
      const place = road.at(distance, signedOffset(side, DOG.offset));
      const canLie =
        distance < road.end - DOG.room.end &&
        !isInOpening(kerbs.openings, side, distance, DOG.room.opening) &&
        crossings.every(
          (crossing) => Math.abs(crossing - distance) > DOG.room.crossing
        ) &&
        isFree(spots, place, DOG.room.spot) &&
        isFree(people, place, DOG.room.person) &&
        isFree([...layout.trees, ...layout.lamps, ...bins], place, DOG.room.thing) &&
        isFree([...layout.stalls, ...heaps], place, DOG.room.stall);
      if (!canLie) continue;
      const yaw = place.yaw + (random() < 0.5 ? 0 : Math.PI) + (random() - 0.5) * 0.7;
      dogs.push({ ...place, y: STREET.footpathHeight, yaw, side, distance });
      break;
    }
  }
  return dogs;
}

// A cow in the parking strip of the main road, where no vehicle is parked, nobody waits or crosses and
// the traffic does not come. Null if there is no such place.
function placeRoadCow({ road, layout, crossings, kerbs }, spots) {
  const parked = [...layout.parkedCars, ...layout.parkedScooters];
  for (let distance = road.spawn + COW.fromSpawn; distance < road.end - 20; distance++) {
    for (const side of SIDES) {
      const place = road.at(distance, signedOffset(side, COW.offset));
      const canStand =
        !isInOpening(kerbs.openings, side, distance, COW.room.opening) &&
        [...crossings, ...road.signals].every(
          (other) => Math.abs(other - distance) > COW.room.crossing
        ) &&
        // People who cross choose their places in the same way.
        [-1, 0, 1].every((along) => !isCrossable(layout, distance + along)) &&
        isFree(spots, place, COW.room.spot) &&
        isFree(parked, place, COW.room.parked);
      if (canStand) return { ...place, y: 0, side, distance };
    }
  }
  return null;
}

// A cow in front of the barricade of a lane that leads nowhere and has no traffic.
function placeLaneCow({ lanes, layout }) {
  const parked = [...layout.parkedCars, ...layout.parkedScooters];
  for (const { path, end, halfWidth, hasTraffic } of lanes) {
    if (!end || end < COW.leastLane || hasTraffic) continue;
    for (const side of [1, -1]) {
      const place = path.at(end - COW.fromEnd, side * (halfWidth - COW.fromWall));
      if (!isFree(parked, place, COW.room.parked)) continue;
      // It looks back up the lane.
      return { ...place, y: 0, yaw: place.yaw + Math.PI, side: null, distance: null };
    }
  }
  return null;
}

// The animals of a map as { dogs, cows }, each { x, y, z, yaw, side, distance }. Everybody has them in the
// same places, because they are as solid as something parked.
export function placeAnimals(map) {
  const spots = findKerbSpots(map);
  const cows = [placeRoadCow(map, spots), placeLaneCow(map)].filter(Boolean);
  return { dogs: placeDogs(map, spots, createRandom(SEED)), cows };
}
