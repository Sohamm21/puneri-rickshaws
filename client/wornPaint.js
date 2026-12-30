import { changeShader } from './shaderChanges.js';
import { getWeatherNoise } from './world/weathering.js';

const VERTEX = /* glsl */ `
#include <project_vertex>
vWearPlace = transformed;
`;

// Where the paint is old: chalky and uneven, with rust that eats up from the bottom and thin scratches.
const COLOUR = /* glsl */ `
#include <color_fragment>
float rusty = 0.0;
{
  vec3 stepX = dFdx(vWearPlace);
  vec3 stepY = dFdy(vWearPlace);
  if (wornShare > 0.0) {
    vec3 facing = abs(cross(stepX, stepY));
    bool isSide = facing.x > facing.z && facing.x > facing.y;
    bool isTop = facing.y > facing.z && facing.y > facing.x;
    vec2 spot = isSide ? vWearPlace.zy : isTop ? vWearPlace.xz : vWearPlace.xy;
    vec2 alongX = isSide ? stepX.zy : isTop ? stepX.xz : stepX.xy;
    vec2 alongY = isSide ? stepY.zy : isTop ? stepY.xz : stepY.xy;
    float blotch = textureGrad(wearNoise, spot * 0.55, alongX * 0.55, alongY * 0.55).g;
    float grain = textureGrad(wearNoise, spot * 2.3 + 0.37, alongX * 2.3, alongY * 2.3).b;
    vec2 drawn = vec2(0.35, 3.4);
    float scratch = textureGrad(wearNoise, spot.yx * drawn + 0.61, alongX.yx * drawn, alongY.yx * drawn).b;
    float low = exp(-max(vWearPlace.y - 0.3, 0.0) / 0.28);
    float eaten = blotch * 0.68 + grain * 0.32 + low * 0.2;
    rusty = wornShare * smoothstep(0.66, 0.72, eaten);
    diffuseColor.rgb *= 0.82 + 0.36 * blotch;
    // Bare primer where something scraped along.
    float scraped = wornShare * smoothstep(0.9, 0.97, scratch);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.35, 0.33), scraped * 0.45);
    // A stain runs round every rusty spot.
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.56, 0.42),
      wornShare * smoothstep(0.58, 0.68, eaten));
    diffuseColor.rgb = mix(diffuseColor.rgb,
      mix(vec3(0.075, 0.03, 0.015), vec3(0.24, 0.085, 0.025), grain), rusty);
  }
}
`;

const ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.95, rusty);
`;

// Lets a material show old paint. Where and how much comes from the `wear` of each point of the shape, from 0 to 1,
// or with `isWhole` from material.userData.wear.value for all of it. Add it after the finishes. Returns the material.
export function wearPaint(material, { isWhole = false } = {}) {
  if (isWhole) material.userData.wear = { value: 0 };
  return changeShader(material, isWhole ? 'whole wear' : 'wear', (shader) => {
    shader.uniforms.wearNoise = { value: getWeatherNoise() };
    if (isWhole) shader.uniforms.wornShare = material.userData.wear;
    const share = isWhole ? 'uniform float wornShare;' : 'varying float vWear;';
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWearPlace;${
          isWhole ? '' : '\nattribute float wear;\nvarying float vWear;'
        }`
      )
      .replace('#include <project_vertex>', isWhole ? VERTEX : `${VERTEX}vWear = wear;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWearPlace;\nuniform sampler2D wearNoise;\n${share}`
      )
      .replace(
        '#include <color_fragment>',
        isWhole ? COLOUR : COLOUR.replaceAll('wornShare', 'vWear')
      )
      .replace('#include <roughnessmap_fragment>', ROUGHNESS);
  });
}
