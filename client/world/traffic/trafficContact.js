import { RICKSHAW } from '../../../shared/config.js';
import { getPushOut } from '../../../shared/map/footprint.js';

const RICKSHAW_SIZE = {
  halfWidth: RICKSHAW.halfWidth,
  halfLength: RICKSHAW.halfLength
};
// Vehicles further away than their own half length plus this cannot touch the rickshaw.
const REACH = 2;

// Keeps a rickshaw and the traffic out of each other. The physics engine is not used for this: it
// treats traffic as endlessly heavy and sometimes notices a touch late, then throws them apart.
export function createTrafficContact(traffic, driving) {
  // Call once per physics step, after the traffic has moved and after world.step().
  return function update(dt) {
    for (const vehicle of traffic.vehicles) {
      if (vehicle.isAway) continue;
      const { x, z, yaw } = traffic.getPlacement(vehicle);
      const rickshaw = driving.getState();
      const apart = Math.hypot(x - rickshaw.x, z - rickshaw.z);
      if (apart > vehicle.halfLength + REACH) continue;

      const { halfWidth, halfLength } = vehicle;
      const pushOut = getPushOut(
        { ...RICKSHAW_SIZE, ...rickshaw },
        { x, z, yaw, halfWidth, halfLength }
      );
      if (!pushOut) continue;
      const before = traffic.getPlacement(vehicle, 0);
      const vehicleSpeed = ((x - before.x) * pushOut.x + (z - before.z) * pushOut.z) / dt;
      driving.leanAway(pushOut, vehicleSpeed, dt);
    }
  };
}
