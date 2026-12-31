import { TRAFFIC } from '../config.js';
import { getDistanceFrom } from './roadView.js';

const { speedBreakers: SLOWING } = TRAFFIC;

// How hard a driver brakes for the speed breakers in front or below, as an acceleration. Infinity
// means that none of them matters now. Those that nobody painted are noticed late. `breakers` come
// from shared/street/speedBreakers.js.
export function getBreakerAcceleration(vehicle, breakers) {
  let acceleration = Infinity;
  for (const { distance, halfLength, kind, paint } of breakers) {
    const place = getDistanceFrom(vehicle, distance);
    const ahead = (place - vehicle.distance) * vehicle.direction;
    const gap = ahead - halfLength - vehicle.halfLength;
    const isPast = ahead < -halfLength - vehicle.halfLength;
    if (isPast || gap > (paint ? SLOWING.notice : SLOWING.lateNotice)) continue;
    const slowly = SLOWING.speeds[kind] * vehicle.habits.breakerHaste;
    // Once on it, they only hold back from going faster than that.
    const wanted =
      gap > 0 && vehicle.speed > slowly
        ? -(vehicle.speed ** 2 - slowly ** 2) / (2 * Math.max(gap, SLOWING.closest))
        : (slowly - vehicle.speed) * SLOWING.firmness;
    // Far away from it, they first let the vehicle roll.
    if (gap > 0 && wanted > -SLOWING.gentlest) continue;
    acceleration = Math.min(acceleration, Math.max(wanted, -SLOWING.hardest));
  }
  return acceleration;
}
