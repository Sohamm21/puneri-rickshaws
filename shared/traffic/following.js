import { TRAFFIC } from '../config.js';

// How hard to speed up or brake behind something `gap` metres ahead that moves at `leaderSpeed`.
// This is the Intelligent Driver Model, which real traffic simulations use: it settles at a safe
// distance without jerking.
export function getAcceleration({ speed, cruiseSpeed, size }, gap, leaderSpeed) {
  const { acceleration, braking, minGap } = size;
  const closing = speed * (speed - leaderSpeed);
  const wantedGap =
    minGap +
    Math.max(
      0,
      speed * TRAFFIC.headway + closing / (2 * Math.sqrt(acceleration * braking))
    );
  const pull = 1 - (speed / cruiseSpeed) ** 4 - (wantedGap / Math.max(gap, 0.1)) ** 2;
  return Math.max(-TRAFFIC.hardestBraking, acceleration * pull);
}

// Metres needed to stop comfortably from the current speed.
export function getStoppingDistance({ speed, size }) {
  return speed ** 2 / (2 * size.braking);
}
