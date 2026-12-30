import { VEHICLE_LIGHTS } from '../config.js';
import { lerp, smoothingFactor } from '../math.js';

const { brake: BRAKE } = VEHICLE_LIGHTS;

// Whether a driver steps on the brake, by the { throttle, brake, isSliding } of the controls and the `speed`. Going back
// is no braking, and neither is a bike that slides on its side.
export function isBrakePressed({ throttle, brake = 0, isSliding = false }, speed) {
  if (isSliding) return false;
  return brake > 0 || (throttle < 0 && speed > BRAKE.standing);
}

// The brake light of one vehicle whose pedal nobody knows. The function it returns gets the speed in every picture, and says
// whether the light is on: while the vehicle slows down or stands. It stays on for a moment, or it would
// flicker behind somebody who keeps correcting their speed.
export function createBrakeLight() {
  let usualSpeed = null;
  let isOn = false;
  let heldFor = 0;

  return function update(speed, dt) {
    const now = Math.abs(speed);
    usualSpeed ??= now;
    usualSpeed = lerp(usualSpeed, now, smoothingFactor(1 / BRAKE.memory, dt));
    const slowing = (usualSpeed - now) / BRAKE.memory;
    const isBraking = now < BRAKE.standing || slowing > (isOn ? BRAKE.off : BRAKE.on);
    heldFor = isBraking ? BRAKE.shortest : Math.max(0, heldFor - dt);
    isOn = heldFor > 0;
    return isOn;
  };
}
