import { CAMERA } from '../../shared/config.js';
import { angleDifference, smoothingFactor } from '../../shared/math.js';

export function createChaseCamera(camera) {
  let yaw = 0;

  function update(target, dt) {
    yaw += angleDifference(yaw, target.yaw) * smoothingFactor(CAMERA.followRate, dt);
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);

    camera.position.set(
      target.x - forwardX * CAMERA.distance,
      target.y + CAMERA.height,
      target.z - forwardZ * CAMERA.distance
    );
    camera.lookAt(
      target.x + forwardX * CAMERA.lookAhead,
      target.y + CAMERA.lookHeight,
      target.z + forwardZ * CAMERA.lookAhead
    );
  }

  return { update };
}
