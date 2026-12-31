import { TRAFFIC } from '../config.js';
import { clamp, lerp } from '../math.js';
import { getMostHeading } from './busStops.js';

// Turns a vehicle towards the sideways position it wants. `heading` is its angle to the road,
// positive towards larger offsets. It only turns while rolling, as real wheels do.
export function steerTowards(vehicle, wantedOffset, dt) {
  const { speed, size, habits } = vehicle;
  const steering = size.steering ?? TRAFFIC.steering;
  const slowness = 1 - clamp(speed / steering.creepUpTo, 0, 1);
  const eagerness = lerp(habits.eagerness, steering.creepEagerness, slowness);
  const sideSpeed = clamp(
    (wantedOffset - vehicle.offset) * eagerness,
    -habits.maxSideSpeed,
    habits.maxSideSpeed
  );
  const steepest = Math.min(
    lerp(size.maxHeading, size.creepHeading, slowness),
    getMostHeading(vehicle)
  );
  const wantedHeading = clamp(
    Math.atan2(sideSpeed, Math.max(speed, 1)),
    -steepest,
    steepest
  );
  // Behaves like a spring that settles without overshooting, so vehicles never twitch.
  const response = lerp(steering.response, steering.creepResponse, slowness);
  const maxTurnChange = lerp(habits.maxTurnChange, steering.creepTurnChange, slowness);
  const turnChange = clamp(
    response * response * (wantedHeading - vehicle.heading) -
      2 * response * vehicle.turnRate,
    -maxTurnChange,
    maxTurnChange
  );
  const fastestTurn = Math.min(
    speed * steering.turnPerMetre,
    habits.maxCornering / Math.max(speed, 0.1),
    steering.fastestTurn ?? Infinity
  );
  vehicle.turnRate = clamp(vehicle.turnRate + turnChange * dt, -fastestTurn, fastestTurn);
  vehicle.heading += vehicle.turnRate * dt;
}
