import RAPIER from '@dimforge/rapier3d-compat';
import { CAR_FOOTPRINT } from '../../shared/street/carParking.js';
import { areTouching } from '../../shared/street/footprint.js';
import { getDirections } from '../../shared/traffic/impact.js';

const { halfWidth, halfLength } = CAR_FOOTPRINT;
// Between bumper and window, clear of the ground that is a collider too.
const SHAPE_HALF_HEIGHT = 0.4;
const SHAPE_Y = 0.7;
// Metres around a car in which things can get in its way. It never slides further.
const REACH = 1.2;
// Metres deeper into something that count as going in, so that rounding does not.
const LEAST_DEPTH = 0.001;

const carShape = new RAPIER.Cuboid(halfWidth, SHAPE_HALF_HEIGHT, halfLength);
const areaShape = new RAPIER.Cuboid(
  halfWidth + REACH,
  SHAPE_HALF_HEIGHT,
  halfLength + REACH
);
const toPosition = ({ x, z }) => ({ x, y: SHAPE_Y, z });
const toRotation = ({ yaw }) => ({
  x: 0,
  y: Math.sin(yaw / 2),
  z: 0,
  w: Math.cos(yaw / 2)
});

// How deep a car at `place` would be inside a collider.
function getDepth(collider, place) {
  const contact = collider.contactShape(
    carShape,
    toPosition(place),
    toRotation(place),
    0
  );
  return Math.max(0, -(contact?.distance ?? 0));
}

// Everything solid that a car with this `collider` could slide into from its `place`. Scooters and
// rickshaws give way, so they are left out. Each one is { collider, depth }, where `depth` is how
// far the car is inside it already, because some are parked in a hedge.
export function findObstacles(world, collider, place) {
  const obstacles = [];
  world.intersectionsWithShape(
    toPosition(place),
    toRotation(place),
    areaShape,
    (found) => {
      obstacles.push({ collider: found, depth: getDepth(found, place) });
      return true;
    },
    undefined,
    undefined,
    collider,
    undefined,
    (found) => !found.parent()?.isDynamic()
  );
  return obstacles;
}

// The collider of the first of `obstacles` that a car at `place` would be inside, or further inside
// than it was at first.
export function findBlocking(obstacles, place) {
  return obstacles.find(
    ({ collider, depth }) => getDepth(collider, place) > depth + LEAST_DEPTH
  )?.collider;
}

// Whether a car at `place` would stand in the moving traffic.
export function isInTraffic(traffic, place) {
  const car = { ...place, ...CAR_FOOTPRINT };
  return traffic.vehicles.some((vehicle) => {
    if (vehicle.isAway) return false;
    const { x, z, yaw } = traffic.getPlacement(vehicle);
    if (Math.hypot(x - place.x, z - place.z) > vehicle.halfLength + 3) return false;
    const { halfWidth: width, halfLength: length } = vehicle;
    return areTouching(car, { x, z, yaw, halfWidth: width, halfLength: length });
  });
}

// How far from the middle of the road the nearest corner of a car at `place` is.
export function getInnerOffset(road, { x, z, yaw }) {
  const { forward, right } = getDirections(yaw);
  const offsets = [-halfLength, halfLength].flatMap((along) =>
    [-halfWidth, halfWidth].map((across) => {
      const cornerX = x + forward.x * along + right.x * across;
      const cornerZ = z + forward.z * along + right.z * across;
      return Math.abs(road.nearest(cornerX, cornerZ).offset);
    })
  );
  return Math.min(...offsets);
}
