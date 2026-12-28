import { angleDifference, lerp } from '../../shared/math.js';

export function interpolateState(from, to, amount) {
  return {
    ...to,
    x: lerp(from.x, to.x, amount),
    y: lerp(from.y, to.y, amount),
    z: lerp(from.z, to.z, amount),
    yaw: from.yaw + angleDifference(from.yaw, to.yaw) * amount,
    speed: lerp(from.speed, to.speed, amount),
    steer: lerp(from.steer, to.steer, amount),
    tilt: lerp(from.tilt, to.tilt, amount),
    // Rivals are sent without these two.
    slip: lerp(from.slip ?? 0, to.slip ?? 0, amount),
    skid: lerp(from.skid ?? 0, to.skid ?? 0, amount)
  };
}
