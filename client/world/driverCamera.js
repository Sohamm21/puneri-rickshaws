import { DRIVER_CAMERA } from '../../shared/config.js';
import { clamp, lerp, smoothingFactor } from '../../shared/math.js';

// Looks out through the eyes of the driver. Dragging turns his head, and he looks at the road
// again once the player lets go and is driving.
export function createDriverCamera(camera) {
  let view = DRIVER_CAMERA;
  let headYaw = 0;
  let headPitch = 0;
  let timeSinceDrag = Infinity;

  // Looks straight ahead again, as `newView` says. That is DRIVER_CAMERA or a variation of it.
  function reset(newView = view) {
    view = newView;
    headYaw = 0;
    headPitch = 0;
    timeSinceDrag = Infinity;
  }

  function turnHead({ dragX, dragY, isDragging }, speed, dt) {
    const { dragSensitivity, mostYaw, mostPitch, returnDelay, returnRate } =
      DRIVER_CAMERA;
    headYaw = clamp(headYaw + dragX * dragSensitivity, -mostYaw, mostYaw);
    headPitch = clamp(headPitch + dragY * dragSensitivity, -mostPitch, mostPitch);
    timeSinceDrag = isDragging ? 0 : timeSinceDrag + dt;
    const isDriving = Math.abs(speed) > DRIVER_CAMERA.returnMinSpeed;
    if (!isDriving || timeSinceDrag < returnDelay) return;
    const amount = smoothingFactor(returnRate, dt);
    headYaw = lerp(headYaw, 0, amount);
    headPitch = lerp(headPitch, 0, amount);
  }

  // `eyes` is where they are in the world, `state` how the rickshaw is drawn and `bump` comes from
  // suspension.js. The eyes move with the cabin, but the head stays more upright than it does,
  // because a horizon that swings about causes nausea.
  function update(eyes, state, bump, input, dt) {
    turnHead(input, state.speed, dt);
    const { pitch, tiltShare, bumpShare } = view;
    camera.position.copy(eyes);
    camera.rotation.set(
      pitch + headPitch + bump.pitch * bumpShare,
      state.yaw + headYaw,
      -state.tilt * tiltShare + bump.roll * bumpShare,
      'YXZ'
    );
  }

  return { update, reset };
}
