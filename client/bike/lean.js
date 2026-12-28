import { PHYSICS } from '../../shared/config.js';
import { clamp, easeBetween, lerp, smoothingFactor } from '../../shared/math.js';
import { createSpring } from '../../shared/spring.js';

const GRAVITY = -PHYSICS.gravity;

// How much of the rider's weight is on his foot on the road, from 0 to 1. `lean` is that of BIKE.
export function getFootDown(speed, { footSpeed }) {
  return easeBetween(footSpeed.up, footSpeed.down, Math.abs(speed));
}

// The lean that balances a turn, in radians, above 0 to the right. It gets close to the most slowly
// instead of stopping dead there.
function getBalancedLean(speed, turnRate, { most, heldShare }) {
  const angle = Math.atan((speed * turnRate * heldShare) / GRAVITY);
  return -most * Math.tanh(angle / most);
}

// How far the rider is off balance at walking pace, `time` seconds into the ride. Two swings that never
// quite meet keep it from looking like a clock.
function getSway(speed, time, { balancing, footSpeed }) {
  const { most, swings, fade } = balancing;
  const pace = time * swings * 2 * Math.PI;
  const share =
    easeBetween(footSpeed.down, footSpeed.up, Math.abs(speed)) *
    easeBetween(fade.to, fade.from, Math.abs(speed));
  return most * share * (0.65 * Math.sin(pace) + 0.35 * Math.sin(pace * 1.73 + 1));
}

// Leans a bike into its turns, around the line where its tyres touch the road. `lean` is that of
// BIKE. It is only for the picture, and does not change where the bike drives.
export function createLean(lean) {
  let spring;
  let angle;
  let time;

  // Stands still with a foot on the road.
  function reset() {
    spring = createSpring(lean.follow, lean.standing);
    angle = lean.standing;
    time = 0;
  }

  // Call once per physics step. `turnRate` is in radians a second, above 0 to the left.
  function update(speed, turnRate, dt) {
    const standing = lean.standing * getFootDown(speed, lean);
    time += dt;
    const target = getBalancedLean(speed, turnRate, lean) + standing;
    angle = spring.update(target + getSway(speed, time, lean), dt);
  }

  reset();
  return { update, reset, get: () => angle };
}

// How the rider moves on his seat: into a bend, forward as the bike pulls away and back as it brakes.
// Like the lean, it is only for the picture. `lean` is that of BIKE.
export function createRiderShift({ most, rider }) {
  const shift = { across: 0, ahead: 0 };
  let lastSpeed = null;

  // Call once per frame with how the bike is drawn. Returns how far his back is over to the right and
  // forwards, in radians.
  return function update({ lean, speed }, dt) {
    if (dt <= 0) return shift;
    const gained = (speed - (lastSpeed ?? speed)) / dt;
    const amount = smoothingFactor(rider.rate, dt);
    const ahead = clamp(gained * rider.aheadShare, -rider.mostAhead, rider.mostAhead);
    const across = clamp(lean, -most, most) * rider.leanShare;
    shift.across = lerp(shift.across, across, amount);
    shift.ahead = lerp(shift.ahead, ahead, amount);
    lastSpeed = speed;
    return shift;
  };
}
