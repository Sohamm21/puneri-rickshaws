import { createRandom } from '../random.js';
import { parkCars } from './carParking.js';
import { isNearLane } from './lanes.js';
import { parkScooters } from './scooterParking.js';

const SEED = 2468;
const START = 18;
const WIDTH_FOR_BOTH_SIDES = 4.2;
// From the wall to the middle of a vehicle that stands beside the kerb.
const FROM_WALL = { car: 1.45, scooter: 1.35 };

// Cars along the left of each lane, and rows of scooters on the right where it is wide enough.
// The middle always stays clear.
export function createLaneParking(lanes) {
  const random = createRandom(SEED);
  const cars = [];
  const scooters = [];

  for (const lane of lanes) {
    const { path, halfWidth, end } = lane;
    if (end === null || lane.hasTraffic) continue;
    // Parking where another lane joins would block it.
    const otherLanes = lanes.filter((other) => other !== lane);
    const isFree = ({ x, z }) => !isNearLane(otherLanes, x, z, 1);
    const parkRow = (park, options) => {
      const row = park({
        placeAt: path.at,
        from: START,
        to: end - 6,
        random,
        ...options
      });
      // Distances along a lane mean nothing on the main road.
      return row.map((vehicle) => ({ ...vehicle, distance: undefined }));
    };
    cars.push(
      ...parkRow(parkCars, {
        offset: -(halfWidth - FROM_WALL.car),
        isFree: (place, along) => Math.sin(along / 7 + end) > -0.4 && isFree(place)
      })
    );
    if (halfWidth < WIDTH_FOR_BOTH_SIDES) continue;
    scooters.push(
      ...parkRow(parkScooters, {
        offset: halfWidth - FROM_WALL.scooter,
        isFree: (place, along) => Math.sin(along / 5 + end) > 0.35 && isFree(place)
      })
    );
  }
  return { cars, scooters };
}
