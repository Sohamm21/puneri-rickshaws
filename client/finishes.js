import * as THREE from 'three';
import { changeShader } from './shaderChanges.js';

// How the parts of a model reflect light, by the name of the part, as [roughness, metalness].
// Roughness goes from 0 for a mirror to 1 for chalk, and metalness is 1 for bare metal.
const FINISHES = {
  body: [0.3, 0],
  glass: [0.06, 0],
  chrome: [0.14, 1],
  steel: [0.38, 0.9],
  silver: [0.42, 0.85],
  metal: [0.42, 0.85],
  metalDark: [0.5, 0.7],
  rim: [0.34, 0.85],
  silencer: [0.3, 0.9],
  engine: [0.55, 0.7],
  rail: [0.45, 0.6],
  iron: [0.6, 0.5],
  tin: [0.55, 0.5],
  sheet: [0.5, 0.7],
  tyre: [0.93, 0],
  seat: [0.55, 0],
  black: [0.6, 0],
  plate: [0.45, 0],
  lamp: [0.1, 0],
  tailLamp: [0.14, 0],
  indicator: [0.14, 0],
  unlit: [0.12, 0],
  granite: [0.25, 0],
  marble: [0.3, 0]
};

// Whether any of the parts named has a finish of its own.
export function hasFinishes(names) {
  return names.some((name) => name in FINISHES);
}

// Gives every point of a part its finish. Parts that are not listed are plain, with `roughness`.
export function setFinish(geometry, name, roughness) {
  const finish = FINISHES[name] ?? [roughness, 0];
  const { count } = geometry.attributes.position;
  const values = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) values.set(finish, i * 2);
  return geometry.setAttribute('finish', new THREE.BufferAttribute(values, 2));
}

// Makes a material use the finish of each point instead of one for the whole mesh.
export function useFinishes(material) {
  return changeShader(material, 'finishes', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;'
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = vFinish.x;'
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = vFinish.y;'
      );
  });
}
