import { ACCIDENT } from '../../../shared/config.js';
import { getPlayerSize } from '../../../shared/playerSize.js';
import { describeRoadblock } from '../../../shared/street/roadblock.js';
import { getDirections } from '../../../shared/traffic/impact.js';
import { createFallenRiders } from './fallenRiders.js';
import { createFallenScooters } from './fallenScooters.js';
import { isRoughlyNear } from './isRoughlyNear.js';

const { scooter: FALL, goneDistance: GONE_DISTANCE } = ACCIDENT;
// Metres from the rickshaw within which vehicles can get in the way of something that slides.
const NEARBY = 45;
// Seconds that a scooter has to lie still before it can disappear far away.
const SETTLED = 1;

// The ground that something at { x, z, yaw } covers.
function createBox({ x, z, yaw }, { halfWidth, halfLength }) {
  return { x, z, yaw, halfWidth, halfLength };
}

// What is left lying on the road after accidents: scooters and their riders. It keeps them apart
// from the traffic, and sends each scooter back into it once everything has been cleared away.
// `onKnock` is called with a strength from 0 to 1 when a fallen scooter hits something.
export function createAccidents(
  { world, traffic, road, surfaceHeightAt, getGroundHeight },
  onKnock
) {
  const scooters = createFallenScooters(world, surfaceHeightAt, onKnock);
  const riders = createFallenRiders(traffic, road, getGroundHeight);
  let vehicleBoxes = [];
  let rickshawBox = null;

  // Shows what happens to a vehicle in the accident `impact` from impact.js. `away` { x, z, depth }
  // is how the rickshaw has to move to come out of it, and `rickshaw` is its driving state.
  // `lean` is how far a scooter leaned to its left just before, and `isOwn` whether the player on this
  // page did it, who then hears it best.
  function add(vehicle, impact, away, rickshaw, { lean = 0, isOwn = true } = {}) {
    if (!vehicle.size.isTwoWheeler || impact.vehicle.isUpright) return;
    const place = traffic.getPlacement(vehicle);
    const { velocity } = impact.vehicle;
    const speed = Math.max(Math.hypot(velocity.x, velocity.z), 0.001);
    // To the right of the way it goes.
    const right = { x: -velocity.z / speed, z: velocity.x / speed };
    // In a room it can be hit again while it still lies here from the last time.
    scooters.remove(vehicle);
    const beside =
      (place.x - rickshaw.x) * right.x + (place.z - rickshaw.z) * right.z ||
      vehicle.look - 0.5;
    const side = beside < 0 ? -1 : 1;
    const thrown = {
      x: velocity.x + right.x * side * FALL.sideways,
      z: velocity.z + right.z * side * FALL.sideways
    };
    const own = getDirections(place.yaw).right;
    const isToItsRight = thrown.x * own.x + thrown.z * own.z > 0;
    // The physics engine would throw two bodies apart that start inside each other.
    const x = place.x - away.x * away.depth;
    const z = place.z - away.z * away.depth;
    scooters.add(vehicle, {
      place: { x, z, yaw: place.yaw, roll: lean },
      previousPlace: traffic.getPlacement(vehicle, 0),
      velocity: thrown,
      side: isToItsRight ? 1 : -1,
      turn: impact.vehicle.turn - side * FALL.spin,
      isOwn
    });
    riders.throwOff(vehicle, { place: { x, z, yaw: place.yaw }, velocity, side });
  }

  function clear(vehicle) {
    scooters.remove(vehicle);
    riders.remove(vehicle);
    traffic.bringBack(vehicle);
  }

  // Clears a scooter away once it has faded, or when the rickshaw is too far away to see it.
  function tidyUp(rickshaw) {
    for (const { vehicle, pose, stillFor } of [...scooters.fallen.values()]) {
      const { x, z } = pose.position;
      const isFar = Math.hypot(x - rickshaw.x, z - rickshaw.z) > GONE_DISTANCE;
      const isFaded = scooters.getVisibility(vehicle) === 0 && riders.areGone(vehicle);
      if (isFaded || (isFar && stillFor > SETTLED)) clear(vehicle);
    }
  }

  // Call once per physics step, after world.step().
  function update(rickshaw, dt) {
    if (scooters.fallen.size === 0) return;
    rickshawBox = createBox(rickshaw, getPlayerSize(rickshaw));
    vehicleBoxes = traffic.vehicles
      .filter((vehicle) => !vehicle.isAway && isRoughlyNear(vehicle, rickshaw, NEARBY))
      .map((vehicle) => createBox(traffic.getPlacement(vehicle), vehicle))
      .filter(({ x, z }) => Math.hypot(x - rickshaw.x, z - rickshaw.z) < NEARBY);
    scooters.update(vehicleBoxes, rickshaw, dt);
    tidyUp(rickshaw);
  }

  // Call once per frame. People are drawn exactly where they are, not between two steps.
  function updateRiders(frameTime) {
    if (!rickshawBox || scooters.fallen.size === 0) return;
    const boxes = [...vehicleBoxes, ...scooters.getFootprints()];
    riders.update(boxes, rickshawBox, frameTime);
  }

  // Where the scooters are that may still slide, as { x, z }.
  function getLoose() {
    return [...scooters.fallen.values()].map(({ pose }) => pose.position);
  }

  // Everything that the traffic has to steer round, as { x, z, yaw, halfWidth, halfLength }.
  function getObstacles() {
    return [...scooters.getFootprints(), ...riders.getFootprints()];
  }

  // The same for people who walk across: things like standing vehicles, measured along the road.
  function getRoadblocks() {
    return scooters
      .getFootprints()
      .map((footprint) => describeRoadblock(road, footprint));
  }

  // Clears the road, for a new game.
  function reset() {
    for (const vehicle of [...scooters.fallen.keys()]) clear(vehicle);
    traffic.clearAccidents();
  }

  return {
    scooters,
    riders,
    add,
    update,
    updateRiders,
    getLoose,
    getObstacles,
    getRoadblocks,
    getPeopleOnRoad: riders.getPeopleOnRoad,
    reset
  };
}
