import { PEOPLE } from '../../../shared/config.js';
import { angleDifference, clamp } from '../../../shared/math.js';

const { stride: STRIDE } = PEOPLE;
const FULL_TURN = Math.PI * 2;

// Goes smoothly from 0 to 1 while `value` goes from one edge to the other.
function easeBetween(from, to, value) {
  const share = clamp((value - from) / (to - from), 0, 1);
  return share * share * (3 - 2 * share);
}

// What the walk cycle needs to know about someone who is standing still.
// `stride` is where they are in their stride in radians, `pace` how far their legs reach, and
// `run` how much they are running instead of walking.
export function createStride(stride) {
  return { stride, pace: 0, run: 0 };
}

// Moves the legs on for one frame at `speed`. Faster people take longer steps, not just more.
export function takeSteps(person, speed, dt) {
  const length = STRIDE.shortest + STRIDE.longerPerSpeed * speed;
  person.stride += ((FULL_TURN * speed) / length) * dt;
  person.pace =
    easeBetween(0, STRIDE.fullFrom, speed) * Math.min(1, length / STRIDE.longestWalk);
  person.run = easeBetween(STRIDE.runFrom, STRIDE.runUntil, speed);
}

// The fastest somebody may still be going with `remaining` metres left, to stop without a jerk.
export function slowDownFor(remaining, speed, acceleration) {
  const creep = 0.25;
  return Math.min(speed, creep + Math.sqrt(acceleration * Math.max(0, remaining)));
}

// Brings `velocity` (across and along the road) closer to the wanted one, as fast as legs can.
export function easeVelocity(velocity, { across = 0, along = 0 }, maxChange) {
  const missingAcross = across - velocity.across;
  const missingAlong = along - velocity.along;
  const missing = Math.hypot(missingAcross, missingAlong);
  const share = missing > maxChange ? maxChange / missing : 1;
  velocity.across += missingAcross * share;
  velocity.along += missingAlong * share;
}

// Turns the shorter way round, slowing down towards the end.
export function turnTowards(turn, wanted, turnRate, dt) {
  const missing = angleDifference(turn, wanted);
  const fastest = Math.min(turnRate, Math.abs(missing) * turnRate);
  return turn + clamp(missing, -fastest * dt, fastest * dt);
}
