import * as THREE from 'three';
import { changeShader } from '../shaderChanges.js';

const DUST = { colour: 0x8a7b66, amount: 0.2, fadesOver: 0.2, roughness: 0.75 };

// Lays pale road dust on a material, thickest at the bottom and gone higher up. Dark paint needs
// it, because the stains of weathering.js can only make things darker. `amount` is how much, from 0 to 1. Returns the
// material.
export function dustNearRoad(material, amount = DUST.amount) {
  return changeShader(material, 'road dust', (shader) => {
    shader.uniforms.dustColour = { value: new THREE.Color(DUST.colour) };
    shader.uniforms.dustAmount = { value: amount };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vDustHeight;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvDustHeight = max(transformed.y, 0.0);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vDustHeight;\nuniform vec3 dustColour;\nuniform float dustAmount;'
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
float dust = dustAmount * exp(-max(vDustHeight - 0.25, 0.0) / ${DUST.fadesOver});
diffuseColor.rgb = mix(diffuseColor.rgb, dustColour, dust);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, ${DUST.roughness}, min(1.0, dust * 3.0));`
      );
  });
}
