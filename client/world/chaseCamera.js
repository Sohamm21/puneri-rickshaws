import { CAMERA } from '../../shared/config.js';
import { angleDifference, clamp, lerp, smoothingFactor } from '../../shared/math.js';

// Follows behind the rickshaw. Dragging orbits around it, and the view returns behind once
// the player lets go and is driving, so they can always see the road.
export function createChaseCamera(camera, initialYaw = 0) {
  let followYaw = initialYaw;
  let orbitYaw = 0;
  let pitch = CAMERA.pitch;
  let distance = CAMERA.distance;
  let timeSinceDrag = Infinity;

  function applyInput(input, dt) {
    orbitYaw = angleDifference(0, orbitYaw - input.dragX * CAMERA.dragSensitivity);
    pitch = clamp(
      pitch + input.dragY * CAMERA.dragSensitivity,
      CAMERA.minPitch,
      CAMERA.maxPitch
    );
    distance = clamp(
      distance * Math.exp(input.scroll * CAMERA.zoomSensitivity),
      CAMERA.minDistance,
      CAMERA.maxDistance
    );
    timeSinceDrag = input.isDragging ? 0 : timeSinceDrag + dt;
  }

  function returnBehind(speed, dt) {
    const isDriving = Math.abs(speed) > CAMERA.returnMinSpeed;
    if (!isDriving || timeSinceDrag < CAMERA.returnDelay) return;
    const amount = smoothingFactor(CAMERA.returnRate, dt);
    orbitYaw = lerp(orbitYaw, 0, amount);
    pitch = lerp(pitch, CAMERA.pitch, amount);
  }

  function update(target, input, dt) {
    applyInput(input, dt);
    returnBehind(target.speed, dt);
    followYaw +=
      angleDifference(followYaw, target.yaw) * smoothingFactor(CAMERA.followRate, dt);

    const yaw = followYaw + orbitYaw;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const flatDistance = distance * Math.cos(pitch);
    const lookAhead = CAMERA.lookAhead * Math.cos(pitch);
    const lookY = target.y + CAMERA.lookHeight;

    camera.position.set(
      target.x - forwardX * flatDistance,
      lookY + distance * Math.sin(pitch),
      target.z - forwardZ * flatDistance
    );
    camera.lookAt(
      target.x + forwardX * lookAhead,
      lookY,
      target.z + forwardZ * lookAhead
    );
  }

  return { update };
}
