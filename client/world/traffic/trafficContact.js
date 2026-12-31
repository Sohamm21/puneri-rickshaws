import { ACCIDENT } from '../../../shared/config.js';
import { getPushOut } from '../../../shared/street/footprint.js';
import { getDirections, judgeImpact } from '../../../shared/traffic/impact.js';
import { isRoughlyNear } from './isRoughlyNear.js';
import { createTwoWheelerShoves } from './twoWheelerShoves.js';

// Vehicles further away than their own half length plus this cannot touch the rickshaw.
const REACH = 2;
// Metres of extra room when looking for a vehicle that has just stopped against the rickshaw.
const HAIRSBREADTH = 0.03;

// Keeps a rickshaw and the traffic out of each other. The physics engine is not used for this: it
// treats traffic as endlessly heavy and sometimes notices a touch late, then throws them apart.
// `onImpact` is called with the vehicle, the accident from impact.js and the push that parts them,
// once per accident. Without it, or while `canCrash` says no, every touch is a light one.
export function createTrafficContact(
  traffic,
  driving,
  onImpact = null,
  canCrash = () => true
) {
  const shoves = createTwoWheelerShoves(traffic);

  // How fast a vehicle was going just before it touched anything, over the ground.
  function getVelocityBefore(vehicle, place, dt) {
    if (Number.isFinite(vehicle.impactSpeed)) {
      const { forward } = getDirections(place.yaw);
      const speed = vehicle.impactSpeed;
      return { x: forward.x * speed, z: forward.z * speed };
    }
    const before = traffic.getPlacement(vehicle, 0);
    return { x: (place.x - before.x) / dt, z: (place.z - before.z) / dt };
  }

  // Looks whether a touch is an accident, and lets both feel it if so.
  function findImpact(vehicle, rickshawBox, vehicleBox, dt) {
    if (vehicle.crash?.age < ACCIDENT.pause || shoves.isRecent(vehicle)) return;
    // A driver who runs into the rickshaw has stopped by now, up to one step short of it.
    const gap = vehicle.impactSpeed ? vehicle.impactSpeed * dt + HAIRSBREADTH : 0;
    const touch = getPushOut(rickshawBox, {
      ...vehicleBox,
      halfWidth: vehicleBox.halfWidth + gap,
      halfLength: vehicleBox.halfLength + gap
    });
    if (!touch) return;
    const impact = judgeImpact(
      {
        ...rickshawBox,
        ...driving.getWeight(),
        velocity: driving.getVelocity()
      },
      {
        ...vehicleBox,
        kind: vehicle.kind,
        velocity: getVelocityBefore(vehicle, vehicleBox, dt)
      },
      touch
    );
    if (!impact) return;
    if (impact.vehicle.isUpright) shoves.start(vehicle, impact.vehicle, vehicleBox.yaw);
    else traffic.crash(vehicle, impact);
    driving.takeHit(impact.rickshaw);
    onImpact(vehicle, impact, touch);
  }

  // Slides the rickshaw out of a vehicle that it overlaps.
  function keepApart(vehicle, rickshawBox, vehicleBox, dt) {
    const pushOut = getPushOut(rickshawBox, vehicleBox);
    if (!pushOut) return;
    const before = traffic.getPlacement(vehicle, 0);
    const vehicleSpeed =
      ((vehicleBox.x - before.x) * pushOut.x + (vehicleBox.z - before.z) * pushOut.z) /
      dt;
    // Right after an accident both roll on together, instead of the rickshaw stopping dead. A bike
    // always does, or touching the bumper of somebody just ahead would stop it at once.
    const rollsOn = vehicle.crash || driving.getWeight().isTwoWheeler;
    driving.leanAway(pushOut, rollsOn ? vehicleSpeed : Math.max(0, vehicleSpeed), dt);
  }

  // Call once per physics step, after the traffic has moved and after world.step().
  return function update(dt) {
    shoves.update(dt);
    const start = driving.getState();
    for (const vehicle of traffic.vehicles) {
      if (vehicle.isAway) continue;
      const { halfWidth, halfLength } = vehicle;
      if (!isRoughlyNear(vehicle, start, halfLength + REACH)) continue;
      const { x, z, yaw } = traffic.getPlacement(vehicle);
      // Touching the one before can have moved the rickshaw.
      const rickshawBox = driving.getState();
      const apart = Math.hypot(x - rickshawBox.x, z - rickshawBox.z);
      if (apart > halfLength + REACH) continue;

      const vehicleBox = { x, z, yaw, halfWidth, halfLength };
      if (onImpact && canCrash()) findImpact(vehicle, rickshawBox, vehicleBox, dt);
      // One that was shoved just now still moves as before until the next step.
      if (vehicle.isAway || shoves.isNew(vehicle)) continue;
      keepApart(vehicle, rickshawBox, vehicleBox, dt);
    }
  };
}
