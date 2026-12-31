import * as THREE from 'three';
import { getSunColour } from './atmosphere.js';

const DISTANCE = 90;
const SHADOW_RANGE = 48;
// Shadow edges are three of these pixels wide. More pixels would make leaf shadows sharper,
// and sharp ones flash while driving.
const MAP_SIZE = 1024;
const UP = new THREE.Vector3(0, 1, 0);

export function enableShadows(group, { cast = true } = {}) {
  group.traverse((object) => {
    if (!object.isMesh) return;
    const { transparent, userData } = object.material;
    object.castShadow = cast && !transparent && !userData.castsNoShadow;
    object.receiveShadow = true;
  });
}

// The light of the sun, or of the sky after sunset, whose shadows cover the area around the player.
export function createSun(scene, { hasShadows }) {
  const light = new THREE.DirectionalLight();
  light.shadow.mapSize.set(MAP_SIZE, MAP_SIZE);
  light.shadow.bias = -0.0012;
  light.shadow.normalBias = 0.14;
  Object.assign(light.shadow.camera, {
    left: -SHADOW_RANGE,
    right: SHADOW_RANGE,
    top: SHADOW_RANGE,
    bottom: -SHADOW_RANGE,
    near: 1,
    far: DISTANCE * 2
  });
  scene.add(light, light.target);

  const direction = new THREE.Vector3();
  const right = new THREE.Vector3();
  const upward = new THREE.Vector3();
  const pixelSize = (SHADOW_RANGE * 2) / MAP_SIZE;
  const centre = new THREE.Vector3();

  // `from` points at the light. The air takes some blue out of sunlight, which is the blue that
  // the sky shows, so that is its colour if there is none given.
  function setLight({ from, strength, colour = getSunColour(from) }) {
    light.intensity = strength;
    light.color.setRGB(...colour, THREE.LinearSRGBColorSpace);
    direction.copy(from);
    right.crossVectors(UP, direction).normalize();
    upward.crossVectors(direction, right);
  }

  function follow({ x, z }) {
    centre.set(x, 0, z);
    // Moving in whole shadow pixels stops shadow edges from crawling while driving.
    for (const axis of [right, upward]) {
      const position = centre.dot(axis);
      const snapped = Math.round(position / pixelSize) * pixelSize;
      centre.addScaledVector(axis, snapped - position);
    }
    light.target.position.copy(centre);
    light.position.copy(centre).addScaledVector(direction, DISTANCE);
  }

  // Turns the shadows on or off. Every material needs another shader the first time that they are on. After that the
  // light keeps them and only makes them invisible, so that it costs nothing to change.
  function setShadows(isOn) {
    if (isOn) light.castShadow = true;
    light.shadow.intensity = isOn ? 1 : 0;
  }
  setShadows(hasShadows);

  return { setLight, follow, setShadows };
}
