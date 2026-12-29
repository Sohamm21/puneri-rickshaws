import { TRAFFIC } from '../../shared/config.js';
import { carriesWoman } from './traffic/twoWheelerLooks.js';

// Gutka never flies further than this from the rickshaw, measured to the end of a vehicle.
const REACH = 5;
// A little wider than a body, because the stream is thin and hard to aim.
const PERSON_SIZE = { halfWidth: 0.35, halfLength: 0.3 };
// The vehicles of other players, up to the head of a rider and the roof of an auto.
const RIVAL_HEIGHTS = { bike: 1.65, auto: 1.75 };

// Finds everyone that gutka could land on, as boxes of
// { x, z, yaw, halfWidth, halfLength, height, isWoman }. A vehicle counts as a woman if one is
// riding it. `getPeopleNear` is the one from people.js, and `getRivals` returns the other players as getBodies of
// rivals/index.js does. Their targets also have a `rival`, which is their id.
export function createSpitTargets(traffic, getPeopleNear, getRivals = () => []) {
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

  // Other players within reach, but not whoever lies on the road.
  function getRivalTargets({ x, z }) {
    return getRivals()
      .filter(
        ({ state, isLying }) =>
          !isLying && Math.hypot(state.x - x, state.z - z) <= REACH + state.halfLength
      )
      .map(({ id, vehicle, state }) => ({
        x: state.x,
        z: state.z,
        yaw: state.yaw,
        halfWidth: state.halfWidth,
        halfLength: state.halfLength,
        height: RIVAL_HEIGHTS[vehicle],
        isWoman: false,
        rival: id
      }));
  }

  return function getTargets(place) {
    const people = getPeopleNear(place, REACH);
    return [
      ...getRivalTargets(place),
      ...people.map((person) => ({ ...person, ...PERSON_SIZE })),
      ...getVehicles(place)
    ];
  };
}
