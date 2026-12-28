import { ACCIDENT, BIKE } from '../../../shared/config.js';
import { clamp, moveTowards } from '../../../shared/math.js';
import { areTouching } from '../../../shared/street/footprint.js';
import { getDirections } from '../../../shared/traffic/impact.js';
import { getPassingRange } from '../../../shared/traffic/roomOnRoad.js';

const { meeting: MEETING } = BIKE;

// Two-wheelers of the traffic that a bike has shoved without knocking them down: they are pushed on or
// held back, slide a little sideways, swerve and then ride on.
export function createTwoWheelerShoves(traffic) {
  // By vehicle: seconds since the shove, and how fast it still slides to its right.
  const shoved = new Map();

  // `velocity` { x, z } is the new one of a vehicle that faces `yaw`, as judged by impact.js.
  function start(vehicle, { velocity }, yaw) {
    const { forward, right } = getDirections(yaw);
    const along = velocity.x * forward.x + velocity.z * forward.z;
    const across = velocity.x * right.x + velocity.z * right.z;
    const speed = Math.max(0, along);
    const swerve = clamp(
      across * MEETING.swerve,
      -MEETING.hardestSwerve,
      MEETING.hardestSwerve
    );
    Object.assign(vehicle, {
      speed,
      velocity: speed * vehicle.direction,
      heading: vehicle.heading + swerve * vehicle.direction,
      pushLeft: MEETING.holdTime,
      pushSpeed: speed
    });
    shoved.set(vehicle, { age: 0, across });
  }

  // Whether a sideways position is on the road and not inside another vehicle.
  function isFree(vehicle, offset) {
    const { halfWidth, halfLength } = vehicle;
    const [least, most] = getPassingRange(vehicle);
    if (offset > Math.max(most, vehicle.offset)) return false;
    if (offset < Math.min(least, vehicle.offset)) return false;
    const box = {
      ...traffic.getPlacement({ ...vehicle, offset }),
      halfWidth,
      halfLength
    };
    return traffic.vehicles.every((other) => {
      if (other === vehicle || other.isAway) return true;
      const place = traffic.getPlacement(other);
      if (Math.hypot(place.x - box.x, place.z - box.z) > other.halfLength + 2)
        return true;
      const { halfWidth: width, halfLength: length } = other;
      return !areTouching(box, { ...place, halfWidth: width, halfLength: length });
    });
  }

  // Call once per physics step, after the traffic has moved.
  function update(dt) {
    for (const [vehicle, shove] of shoved) {
      shove.age += dt;
      const isOver = shove.age > ACCIDENT.pause && shove.across === 0;
      if (vehicle.isAway || isOver) {
        shoved.delete(vehicle);
        continue;
      }
      // North is the way that offsets are measured in, and somebody going south faces the other way.
      const offset = vehicle.offset + shove.across * vehicle.direction * dt;
      if (isFree(vehicle, offset)) vehicle.offset = offset;
      else shove.across = 0;
      shove.across = moveTowards(shove.across, 0, MEETING.sideFriction * dt);
    }
  }

  // Whether it was shoved so shortly ago that the same touch may still go on.
  const isRecent = (vehicle) => shoved.get(vehicle)?.age < ACCIDENT.pause;

  // Whether it was shoved in this very step.
  const isNew = (vehicle) => shoved.get(vehicle)?.age === 0;

  return { start, update, isRecent, isNew };
}
