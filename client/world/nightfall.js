import * as THREE from 'three';
import { changeShader } from '../shaderChanges.js';

// How far lamps are lit, from 0 by day to 1 after sunset. Every shader that glows reads this one
// uniform, so nothing has to be compiled again when the time of day changes.
export const nightfall = { value: 0 };
const NEVER = { value: 0 };

export function setNightfall(amount) {
  nightfall.value = amount;
}

// The nightfall that a material sees, which is none if its lamps stay off.
export function getNightfallFor(material) {
  return material.userData.staysDark ? NEVER : nightfall;
}

// Keeps the lamps of everything in a group off at night, as on parked cars. Call it before the
// group is drawn for the first time.
export function keepDark(group) {
  group.traverse(({ material }) => {
    if (material) material.userData.staysDark = true;
  });
  return group;
}

// Makes the glow of a material `night` times as bright at night, and `day` times by day. Returns the
// material.
export function glowAtNight(material, night, day = 1) {
  return changeShader(material, 'glow', (shader) => {
    shader.uniforms.nightfall = getNightfallFor(material);
    shader.uniforms.glowStrength = { value: new THREE.Vector2(day, night) };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float nightfall;\nuniform vec2 glowStrength;'
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(glowStrength.x, glowStrength.y, nightfall);'
      );
  });
}

// A painted board of a famous shop that only lights up at night.
export function createLitSign(map, roughness) {
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness,
    emissive: 0xffffff,
    emissiveMap: map
  });
  return glowAtNight(material, 0.8, 0);
}
