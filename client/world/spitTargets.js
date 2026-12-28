import { TRAFFIC } from '../../shared/config.js';
import { carriesWoman } from './traffic/twoWheelerLooks.js';

// Gutka never flies further than this from the rickshaw, measured to the end of a vehicle.
const REACH = 5;
// A little wider than a body, because the stream is thin and hard to aim.
const PERSON_SIZE = { halfWidth: 0.35, halfLength: 0.3 };

// Finds everyone that gutka could land on, as boxes of
// { x, z, yaw, halfWidth, halfLength, height, isWoman }. A vehicle counts as a woman if one is
// riding it. `getPeopleNear` is the one from people.js.
export function createSpitTargets(traffic, getPeopleNear) {
  // Vehicles within reach of the place { x, z }.
  function getVehicles({ x, z }) {
    const targets = [];
    for (const vehicle of traffic.vehicles) {
      if (vehicle.isAway) continue;
      const place = traffic.getPlacement(vehicle);
      const { kind, halfWidth, halfLength } = vehicle;
      if (Math.hypot(place.x - x, place.z - z) > REACH + halfLength) continue;
      const { height } = TRAFFIC.kinds[kind];
      const isWoman = carriesWoman(vehicle);
      targets.push({ ...place, halfWidth, halfLength, height, isWoman });
    }
    return targets;
  }

  return function getTargets(place) {
    const people = getPeopleNear(place, REACH);
    return [
      ...people.map((person) => ({ ...person, ...PERSON_SIZE })),
      ...getVehicles(place)
    ];
  };
}
