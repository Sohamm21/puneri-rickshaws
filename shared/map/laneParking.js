import { createRandom } from '../random.js';
import { isNearLane } from './lanes.js';
import { parkScooters } from './scooterParking.js';

const SEED = 2468;
const START = 18;
const WIDTH_FOR_BOTH_SIDES = 4.2;
const FROM_WALL = { car: 1, scooter: 1 };

// Cars along the left of each lane, and rows of scooters on the right where it is wide enough.
// The middle always stays clear.
export function createLaneParking(lanes) {
  const random = createRandom(SEED);
  const cars = [];
  const scooters = [];
  const describe = (side) => ({ side, size: random(), variant: random() });

  for (const lane of lanes) {
    const { path, halfWidth, end } = lane;
    if (end === null) continue;
    // Parking where another lane joins would block it.
    const otherLanes = lanes.filter((other) => other !== lane);
    const isFree = ({ x, z }) => !isNearLane(otherLanes, x, z, 1);
    for (let along = START; along < end - 6; along += 4.8 + random() * 2.5) {
      if (random() < 0.35) continue;
      const place = path.at(along, -(halfWidth - FROM_WALL.car));
      if (isFree(place)) cars.push({ ...describe('west'), ...place });
    }
    if (halfWidth < WIDTH_FOR_BOTH_SIDES) continue;
    const row = parkScooters({
      placeAt: path.at,
      from: START,
      to: end - 6,
      offset: halfWidth - FROM_WALL.scooter,
      random,
      isFree: (place, along) => Math.sin(along / 5 + end) > 0.35 && isFree(place)
    });
    // Distances along a lane mean nothing on FC Road.
    scooters.push(...row.map((scooter) => ({ ...scooter, distance: undefined })));
  }
  return { cars, scooters };
}
