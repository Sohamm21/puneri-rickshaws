import { TRAFFIC } from '../config.js';
import { clamp, lerp } from '../math.js';

const { steering } = TRAFFIC;

// Turns a vehicle towards the sideways position it wants. `heading` is its angle to the road,
// positive towards larger offsets. It only turns while rolling, as real wheels do.
export function steerTowards(vehicle, wantedOffset, dt) {
  const { speed, size } = vehicle;
  const slowness = 1 - clamp(speed / steering.creepUpTo, 0, 1);
  const eagerness = lerp(steering.eagerness, steering.creepEagerness, slowness);
  const sideSpeed = clamp(
    (wantedOffset - vehicle.offset) * eagerness,
    -steering.maxSideSpeed,
    steering.maxSideSpeed
  );
  const steepest = lerp(size.maxHeading, size.creepHeading, slowness);
  const wantedHeading = clamp(
    Math.atan2(sideSpeed, Math.max(speed, 1)),
    -steepest,
    steepest
  );
  // Behaves like a spring that settles without overshooting, so vehicles never twitch.
  const response = lerp(steering.response, steering.creepResponse, slowness);
  const maxTurnChange = lerp(steering.maxTurnChange, steering.creepTurnChange, slowness);
  const turnChange = clamp(
    response * response * (wantedHeading - vehicle.heading) -
      2 * response * vehicle.turnRate,
    -maxTurnChange,
    maxTurnChange
  );
  const fastestTurn = Math.min(
    speed * steering.turnPerMetre,
    steering.maxCornering / Math.max(speed, 0.1)
  );
  vehicle.turnRate = clamp(vehicle.turnRate + turnChange * dt, -fastestTurn, fastestTurn);
  vehicle.heading += vehicle.turnRate * dt;
}
