import { changeShader } from '../../shaderChanges.js';

const VERTEX_SETUP = /* glsl */ `
#include <common>
attribute vec2 tarWear;
varying vec2 vTarWear;
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
varying vec2 vTarWear;
`;

// Polished tar, darker repairs with ragged edges, and dust on top. All of it is found by the place in the
// world, so tar that overlaps at a junction looks the same. It uses what weathering.js works out.
const FRAGMENT_COLOUR = /* glsl */ `
#include <roughnessmap_fragment>
{
  float ragged = weatherStain * 0.12 + weatherGrain * 0.1;
  float polish = texture2D(weatherNoise, weatherSpot * 0.021 + 0.31).r;
  diffuseColor.rgb *= mix(0.86, 1.22, smoothstep(0.3, 0.75, polish));
  float repair = texture2D(weatherNoise, weatherSpot * 0.027 + 0.67).g + ragged;
  float leastRepair = 0.76 - vTarWear.y * 0.16;
  diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(leastRepair, leastRepair + 0.035, repair);
  float dust = clamp(vTarWear.x + weatherBroad * 0.5 + ragged - 0.12, 0.0, 1.0);
  dust *= smoothstep(0.0, 0.15, vTarWear.x) * 0.8;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.16, 0.105), dust);
}
`;

// Wears down the tar of the routes. Its geometry needs `tarWear`: how much dust and how many extra repairs
// there are at each point, from 0 to 1. The material has to be weathered as well. Returns the material.
export function wearTar(material) {
  return changeShader(material, 'tarWear', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTarWear = tarWear;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_COLOUR);
  });
}
