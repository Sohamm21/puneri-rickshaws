import { ACCIDENT, PEOPLE, PHYSICS, STREET, TRAFFIC_SHARING } from '../config.js';
import { describeRoadblock } from '../street/roadblock.js';

const { scooter: SCOOTER, rider: RIDER } = ACCIDENT;
const { fallen: FALLEN } = TRAFFIC_SHARING;
const SCOOTER_BRAKING = SCOOTER.friction * -PHYSICS.gravity;

// How far and how long something slides that starts at `speed`.
function getSlide(speed, braking) {
  return { metres: speed ** 2 / (2 * braking), time: speed / braking };
}

// Remembers the two-wheelers that lie on the road, for traffic without a physics engine. Where they
// and their riders come to rest is worked out at once, about where the pages show them.
export function createFallenTwoWheelers(traffic, road) {
  const fallen = new Map();

  // A place { x, z } that is not behind the parked vehicles of the main road, which stop whatever slides.
  // On the roads around it nothing does.
  function keepOnRoad({ x, z }) {
    const { distance, offset } = road.nearest(x, z);
    const outward = Math.abs(offset);
    const isElsewhere = outward > STREET.boundaryOffset;
    if (outward <= STREET.drivingHalfWidth || isElsewhere) return { x, z };
    return road.at(distance, Math.sign(offset) * STREET.drivingHalfWidth);
  }

  // Lets a two-wheeler lie down that was knocked over and then went at `velocity` { x, z }.
  function add(vehicle, velocity) {
    const { x, z, yaw } = traffic.getPlacement(vehicle);
    const speed = Math.hypot(velocity.x, velocity.z);
    const along = speed > 0 ? { x: velocity.x / speed, z: velocity.z / speed } : velocity;
    const slide = getSlide(Math.min(speed, SCOOTER.fastest), SCOOTER_BRAKING);
    const thrown = Math.min(speed * RIDER.speedShare, RIDER.fastest);
    const flight =
      thrown * FALLEN.toppleTime + getSlide(thrown, PEOPLE.accident.friction).metres;
    // The place this many metres further on.
    const getRest = (metres) =>
      keepOnRoad({ x: x + along.x * metres, z: z + along.z * metres });
    const riderYaw = speed > 0 ? Math.atan2(-along.x, -along.z) : yaw;
    fallen.set(vehicle, {
      // Everything that lies there, until when in seconds from now.
      things: [
        {
          ...getRest(slide.metres),
          yaw,
          halfWidth: FALLEN.scooterHalfWidth,
          halfLength: vehicle.halfLength,
          left: slide.time + SCOOTER.lyingTime
        },
        {
          ...getRest(flight),
          yaw: riderYaw,
          halfWidth: RIDER.halfWidth,
          halfLength: RIDER.halfLength,
          left: FALLEN.toppleTime + RIDER.lyingTime
        }
      ],
      // Not back before it has faded on every page.
      left: slide.time + SCOOTER.lyingTime + SCOOTER.fadeTime + FALLEN.spareTime
    });
  }

  // Lets time pass, and sends whoever has been cleared away back into the traffic.
  function update(dt) {
    for (const [vehicle, wreck] of fallen) {
      for (const thing of wreck.things) thing.left -= dt;
      wreck.left -= dt;
      if (wreck.left > 0) continue;
      fallen.delete(vehicle);
      traffic.bringBack(vehicle);
    }
  }

  // Everything that the traffic has to steer round, as { x, z, yaw, halfWidth, halfLength }.
  function getObstacles() {
    return [...fallen.values()].flatMap(({ things }) =>
      things.filter(({ left }) => left > 0)
    );
  }

  // The two-wheelers alone, as people who cross see them.
  function getRoadblocks() {
    return [...fallen.values()]
      .filter(({ things: [scooter] }) => scooter.left > 0)
      .map(({ things: [scooter] }) => describeRoadblock(road, scooter));
  }

  return { add, update, getObstacles, getRoadblocks };
}
