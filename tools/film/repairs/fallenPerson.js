import { updateFall as updateInGame } from '../../../shared/people/fallenPerson.js';
import { angleDifference } from '../../../shared/math.js';

export * from '../../../shared/people/fallenPerson.js';

// Share of the turn that is left. In the game somebody who is thrown turns onto his back within a tenth of a second,
// which slow motion shows as a jerk.
const CALMER = 0.3;

// Moves a fall on as in the game, but with a body that turns slowly in the air.
export function updateFall(fall, dt) {
  const { yaw } = fall;
  const way = updateInGame(fall, dt);
  fall.yaw = yaw + angleDifference(yaw, fall.yaw) * CALMER;
  return way;
}
