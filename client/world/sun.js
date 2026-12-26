import * as THREE from 'three';

const DIRECTION = new THREE.Vector3(-0.62, 0.72, 0.42).normalize();
const DISTANCE = 90;
const SHADOW_RANGE = 48;
const UP = new THREE.Vector3(0, 1, 0);

export function enableShadows(group, { cast = true } = {}) {
  group.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = cast && !object.material.transparent;
    object.receiveShadow = true;
  });
}

// Afternoon sun whose shadows cover the area around the player.
export function createSun(scene) {
  const isPhone = window.matchMedia('(pointer: coarse)').matches;
  const mapSize = isPhone ? 1024 : 2048;
  const light = new THREE.DirectionalLight(0xffe9c8, 4.2);
  light.castShadow = true;
  light.shadow.mapSize.set(mapSize, mapSize);
  light.shadow.bias = -0.0012;
  light.shadow.normalBias = 0.14;
  light.shadow.radius = 2.5;
  Object.assign(light.shadow.camera, {
    left: -SHADOW_RANGE,
    right: SHADOW_RANGE,
    top: SHADOW_RANGE,
    bottom: -SHADOW_RANGE,
    near: 1,
    far: DISTANCE * 2
  });
  scene.add(light, light.target);

  const right = new THREE.Vector3().crossVectors(UP, DIRECTION).normalize();
  const upward = new THREE.Vector3().crossVectors(DIRECTION, right);
  const pixelSize = (SHADOW_RANGE * 2) / mapSize;
  const centre = new THREE.Vector3();

  function follow({ x, z }) {
    centre.set(x, 0, z);
    // Moving in whole shadow pixels stops shadow edges from crawling while driving.
    for (const axis of [right, upward]) {
      const position = centre.dot(axis);
      const snapped = Math.round(position / pixelSize) * pixelSize;
      centre.addScaledVector(axis, snapped - position);
    }
    light.target.position.copy(centre);
    light.position.copy(centre).addScaledVector(DIRECTION, DISTANCE);
  }

  return { follow };
}
