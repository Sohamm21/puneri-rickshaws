import { SMOKE } from '../../shared/config.js';
import { clamp, easeBetween, lerp } from '../../shared/math.js';

const { victim: VICTIM } = SMOKE;

// What the smoke of a bike does to the player's auto: for a while it cannot go so fast, and there is soot on the
// windscreen. It only does the sums.
export function createSmother() {
  let time = Infinity;
  let speedBefore = 0;

  const isOn = () => time < VICTIM.time;

  // The smoke comes in at this speed.
  function start(speed) {
    time = 0;
    speedBefore = Math.abs(speed);
  }

  // The fastest that the auto can go now. It gets there little by little, because smoke is not a wall.
  function getTopSpeed() {
    if (!isOn()) return Infinity;
    const slowest = Math.max(VICTIM.leastTopSpeed, speedBefore * VICTIM.speedShare);
    const from = Math.max(speedBefore, slowest);
    return lerp(from, slowest, easeBetween(0, VICTIM.slowingTime, time));
  }

  // How much soot is on the glass, from 0 to 1. It clears towards the end and just after it.
  function getSoot() {
    const { soot } = VICTIM;
    if (time >= VICTIM.time + soot.after) return 0;
    const arrived = easeBetween(0, soot.arrival, time);
    const left =
      1 - easeBetween(VICTIM.time - soot.before, VICTIM.time + soot.after, time);
    return clamp(arrived * left, 0, 1);
  }

  return {
    start,
    isOn,
    getTopSpeed,
    getSoot,
    update: (dt) => (time += dt),
    reset: () => (time = Infinity)
  };
}
