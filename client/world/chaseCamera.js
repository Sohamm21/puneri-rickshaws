import * as THREE from 'three';
import { CAMERA } from '../../shared/config.js';

export function createChaseCamera(camera) {
  const target = new THREE.Vector3();
  let yaw = 0;

  return {
    update(state, dt) {
      const turn = Math.atan2(Math.sin(state.yaw - yaw), Math.cos(state.yaw - yaw));
      yaw += turn * (1 - Math.exp(-CAMERA.followRate * dt));

      const forwardX = -Math.sin(yaw);
      const forwardZ = -Math.cos(yaw);
      camera.position.set(
        state.x - forwardX * CAMERA.distance,
        state.y + CAMERA.height,
        state.z - forwardZ * CAMERA.distance
      );
      target.set(
        state.x + forwardX * CAMERA.lookAhead,
        state.y + 1,
        state.z + forwardZ * CAMERA.lookAhead
      );
      camera.lookAt(target);
    }
  };
}
