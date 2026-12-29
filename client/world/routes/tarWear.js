import { changeShader } from '../../shaderChanges.js';
import { SHEEN_LIGHT, SHEEN_SETUP } from '../roadSheen.js';

// Metres from the middle of the road to the middle of a lane, and from there to the wheels.
export const TRACK_LANE = 1.25;
const TRACK_GAUGE = 0.65;

const VERTEX_SETUP = /* glsl */ `
#include <common>
attribute vec4 tarWear;
varying vec4 vTarWear;
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
varying vec4 vTarWear;
${SHEEN_SETUP}
`;

// Polished tar, darker repairs with ragged edges, and dust on top. All of it is found by the place in the
// world, so tar that overlaps at a junction looks the same. It uses what weathering.js works out.
const FRAGMENT_COLOUR = /* glsl */ `
#include <roughnessmap_fragment>
float tarPolish = 0.12;
{
  float ragged = weatherStain * 0.12 + weatherGrain * 0.1;
  float polish = texture2D(weatherNoise, weatherSpot * 0.021 + 0.31).r;
  diffuseColor.rgb *= mix(0.92, 1.14, smoothstep(0.3, 0.75, polish));
  // Two tracks in each lane, and oil between them.
  float inLane = abs(abs(vTarWear.w) - ${TRACK_LANE.toFixed(3)});
  float fromTrack = (inLane - ${TRACK_GAUGE.toFixed(3)}) / 0.3;
  float track = vTarWear.z * exp(-fromTrack * fromTrack) * clamp(0.75 + ragged * 2.0, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 - 0.42 * track;
  float oil = vTarWear.z * exp(-inLane * inLane * 14.0) * smoothstep(0.03, 0.12, ragged);
  diffuseColor.rgb *= 1.0 - 0.35 * oil;
  roughnessFactor = mix(roughnessFactor, 0.72, track);
  tarPolish += 0.55 * track;
  float repair = texture2D(weatherNoise, weatherSpot * 0.027 + 0.67).g + ragged;
  float leastRepair = 0.76 - vTarWear.y * 0.16;
  diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(leastRepair, leastRepair + 0.035, repair);
  float dust = clamp(vTarWear.x + weatherBroad * 0.5 + ragged - 0.12, 0.0, 1.0);
  dust *= smoothstep(0.0, 0.15, vTarWear.x) * 0.8;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.16, 0.105), dust);
  tarPolish *= 1.0 - dust;
}
`;

// Wears down the tar of the routes. Its geometry needs `tarWear`: how much dust, how many extra repairs
// and how strong wheel tracks there are at each point, from 0 to 1, and the metres from the middle of the
// road, squeezed so that its lanes are at TRACK_LANE. The material has to be weathered as well. Returns the material.
export function wearTar(material) {
  return changeShader(material, 'tarWear', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTarWear = tarWear;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_COLOUR)
      .replace('#include <lights_fragment_end>', SHEEN_LIGHT);
  });
}
