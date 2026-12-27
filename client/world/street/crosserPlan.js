import { PEOPLE } from '../../../shared/config.js';

const { crossing: CROSSING } = PEOPLE;

// What somebody in the middle of the road can do.
export const PLANS = { go: 'go', stop: 'stop', dash: 'dash', retreat: 'retreat' };

function choosePlan({ isInPath, willMeet, escape }) {
  if (isInPath) return escape > 0 ? PLANS.dash : PLANS.retreat;
  return willMeet ? PLANS.stop : PLANS.go;
}

// Lets a crosser react to `danger`. They stick to what they decided for a moment, because
// thinking again every frame makes them twitch. Only being in the way changes a mind at once.
export function updatePlan(crosser, danger, dt) {
  crosser.planLeft = Math.max(0, crosser.planLeft - dt);
  const plan = choosePlan(danger);
  if (plan === crosser.plan) return;
  const isRunningClear = crosser.plan === PLANS.dash || crosser.plan === PLANS.retreat;
  const isUrgent = danger.isInPath && !isRunningClear;
  if (crosser.planLeft > 0 && !isUrgent) return;
  crosser.plan = plan;
  crosser.planLeft = CROSSING.commitTime;
}

// The speed at which someone gets on with crossing. A horn makes them run.
export function getCrossingSpeed({ hornLeft, speed }) {
  return hornLeft > 0 ? CROSSING.hurrySpeed : speed;
}

// How fast the plan takes them across the road, positive to the east.
export function getPlannedSpeed(crosser) {
  const { plan, direction } = crosser;
  if (plan === PLANS.stop) return 0;
  if (plan === PLANS.dash) return direction * CROSSING.hurrySpeed;
  if (plan === PLANS.retreat) return -direction * CROSSING.hurrySpeed;
  return direction * getCrossingSpeed(crosser);
}
