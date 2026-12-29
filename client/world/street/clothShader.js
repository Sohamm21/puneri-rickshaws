import { changeShader } from '../../shaderChanges.js';
import { SCARF_FRAGMENT } from './scarfShader.js';

// What a vertex of a person is made of, stored in `surface.x`. Clothes are dyed in each person's
// own colour, and cloth already has its colour. Scarves have one number for each print.
export const SURFACES = {
  plain: 0,
  clothes: 1,
  skin: 2,
  phone: 3,
  hair: 4,
  cloth: 5,
  plainScarf: 6,
  flowerScarf: 7,
  dottedScarf: 8,
  stripedScarf: 9,
  glossy: 10,
  // Cloth in the second colour of each person, and a bag.
  second: 11,
  bag: 12
};

// Each vertex needs `limb` and `surface` as in walkCycle.js. `REST` is where it is on somebody who
// stands straight, so folds and patterns stay where they are while the cloth moves.
const DRESS_VERTEX = /* glsl */ `
#include <common>
varying vec3 vRest;
// What it is made of, then which part of the body it covers: 0 for the body, 1 for an arm and 2
// for a leg.
varying vec2 vDress;
#ifdef HAS_OWN_LIMBS
attribute vec4 limb;
attribute vec2 surface;
attribute vec3 rest;
#define REST rest
#ifdef HAS_PATTERN
attribute float pattern;
varying float vPattern;
#endif
#else
#define REST position
varying float vPattern;
#endif
`;

const DRESS_FRAGMENT = /* glsl */ `
#include <common>
varying vec3 vRest;
varying vec2 vDress;
#if !defined(HAS_OWN_LIMBS) || defined(HAS_PATTERN)
varying float vPattern;
#endif

bool isMadeOf(float kind) { return abs(vDress.x - kind) < 0.5; }

// Sharp on one side and round on the other, like a crease.
float crease(float angle) {
  float wave = 0.5 + 0.5 * sin(angle);
  return wave * wave;
}
${SCARF_FRAGMENT}
// How far folds stand out from the cloth, in metres. They gather where the body bends.
float getFolds() {
  vec3 spot = vRest;
  float uneven = sin(spot.y * 17.0 + spot.x * 23.0) + sin(spot.z * 31.0 - spot.y * 11.0);
  if (isScarf()) return getScarfFolds(spot, uneven);
  if (vDress.y > 1.5) {
    float side = abs(spot.x) - 0.09;
    float knee = exp(-pow((spot.y - 0.5) / 0.1, 2.0));
    float ankle = exp(-pow((spot.y - 0.08) / 0.09, 2.0));
    float thigh = smoothstep(0.62, 0.85, spot.y);
    float across = crease(spot.y * 95.0 + side * 45.0 + uneven * 1.6);
    float along = crease(side * 75.0 + spot.y * 24.0 + uneven);
    return 0.0042 * across * (knee * 0.8 + ankle) + 0.004 * along * (thigh + 0.3);
  }
  if (vDress.y > 0.5) {
    float around = spot.z * 48.0;
    float elbow = exp(-pow((spot.y - 1.12) / 0.09, 2.0));
    float shoulder = smoothstep(1.27, 1.36, spot.y);
    float across = crease(spot.y * 88.0 + around * 0.7 + uneven * 1.5);
    float along = crease(around + spot.y * 30.0 + uneven);
    return 0.0036 * across * (elbow + 0.25) + 0.003 * along * (shoulder + 0.35);
  }
  // Pulled from the armpits towards the waist, and hanging straight below it.
  float side = abs(spot.x);
  float pulled = crease(spot.y * 42.0 - side * 58.0 + uneven * 1.7);
  float hanging = crease(spot.x * 64.0 + spot.y * 7.0 + uneven * 1.3);
  float waist = exp(-pow((spot.y - 1.02) / 0.11, 2.0));
  float gathered = crease(spot.y * 74.0 + spot.x * 14.0 + uneven * 1.8);
  float chest = smoothstep(0.04, 0.13, side) * smoothstep(1.0, 1.2, spot.y);
  return 0.0046 * pulled * chest + 0.0042 * gathered * waist * 0.7
    + 0.0065 * hanging * (1.0 - smoothstep(0.85, 1.15, spot.y));
}
`;

const DRESS_COLOUR = /* glsl */ `
#include <color_fragment>
bool isCloth = isMadeOf(CLOTHES) || isMadeOf(CLOTH) || isMadeOf(SECOND_CLOTH) || isScarf();
if (isScarf()) diffuseColor.rgb = printScarf(diffuseColor.rgb);
#ifdef HAS_FOLDS
float folds = isCloth ? getFolds() : 0.0;
#endif
if (isCloth) {
  // Washed and sunned: broad paler patches, and dust towards the ground.
  float worn = sin(vRest.x * 9.0 + sin(vRest.y * 7.0) * 2.0) * sin(vRest.y * 11.0 + vRest.z * 8.0);
  diffuseColor.rgb *= 1.0 + 0.05 * worn;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.2, 0.155), 0.22 * smoothstep(0.35, 0.0, vRest.y));
  #ifdef HAS_FOLDS
  diffuseColor.rgb *= 0.82 + 42.0 * folds;
  vec2 threads = vec2(vRest.x + vRest.z, vRest.y) * 1500.0;
  float isNear = 1.0 - smoothstep(0.7, 2.2, max(fwidth(threads.x), fwidth(threads.y)));
  diffuseColor.rgb *= 1.0 + 0.07 * sin(threads.x) * sin(threads.y) * isNear;
  #endif
  #if !defined(HAS_OWN_LIMBS) || defined(HAS_PATTERN)
  // Thin stripes or checks woven into some of them. They fade out once they are finer than a
  // pixel, because they would flicker.
  if (isMadeOf(CLOTHES) && vPattern > 0.55) {
    float middle = vDress.y > 0.5 ? sign(vRest.x) * 0.2 : 0.0;
    float around = atan(vRest.z, vRest.x - middle) * (vDress.y > 0.5 ? 9.0 : 27.0);
    vec2 weave = vec2(around, vRest.y * 190.0);
    vec2 lines = smoothstep(0.62, 0.95, sin(weave)) * (1.0 - smoothstep(0.6, 2.2, fwidth(weave)));
    float pattern = max(lines.x, lines.y * step(0.78, vPattern));
    diffuseColor.rgb *= 1.0 - 0.17 * pattern;
  }
  // Small printed flowers on others, which fade out in the same way.
  if (isMadeOf(CLOTHES) && vPattern < 0.3) {
    vec2 print = vec2(atan(vRest.z, vRest.x) * 14.0, vRest.y * 85.0);
    float isSharp = 1.0 - smoothstep(0.5, 1.8, max(fwidth(print.x), fwidth(print.y)));
    float flower = smoothstep(0.55, 0.8, sin(print.x) * sin(print.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.42, 0.28), 0.5 * flower * isSharp);
  }
  // Only a saree reaches this low. It has a woven border, in gold or dark.
  if (isMadeOf(CLOTHES) && vDress.y < 0.5) {
    vec3 border = fract(vPattern * 9.0) < 0.6 ? vec3(0.4, 0.25, 0.06) : diffuseColor.rgb * 0.3;
    float width = 0.09 + 0.08 * fract(vPattern * 23.0);
    diffuseColor.rgb = mix(border, diffuseColor.rgb, smoothstep(width, width + 0.01, vRest.y));
  }
  #endif
}
#ifdef HAS_FOLDS
if (isMadeOf(HAIR)) {
  // Strands run from the crown down to the hairline.
  float around = atan(vRest.x, vRest.z - 0.01) * 46.0;
  float strands = sin(around) * 0.6 + sin(around * 2.7 + vRest.y * 40.0) * 0.4;
  float strandWidth = fwidth(around) * 2.7;
  diffuseColor.rgb *= 1.0 + 0.75 * strands * (1.0 - smoothstep(0.8, 2.5, strandWidth));
}
if (isMadeOf(SKIN)) {
  float blotches = sin(vRest.x * 160.0 + sin(vRest.y * 130.0)) * sin(vRest.y * 170.0 + vRest.z * 90.0);
  diffuseColor.rgb *= 1.0 + 0.025 * blotches;
}
#endif
`;

const DRESS_ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
if (isMadeOf(SKIN)) roughnessFactor = 0.62;
else if (isMadeOf(HAIR)) roughnessFactor = 0.78;
else if (isCloth) roughnessFactor = 0.95;
else if (isMadeOf(GLOSSY)) roughnessFactor = 0.22;
`;

// Tilts the light on the folds.
const DRESS_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#ifdef HAS_FOLDS
if (isCloth) {
  vec3 stepX = dFdx(-vViewPosition);
  vec3 stepY = dFdy(-vViewPosition);
  vec3 acrossX = cross(stepY, normal);
  vec3 acrossY = cross(normal, stepX);
  float area = dot(stepX, acrossX) * faceDirection;
  vec3 tilt = 1.35 * sign(area) * (dFdx(folds) * acrossX + dFdy(folds) * acrossY);
  normal = normalize(abs(area) * normal - tilt);
}
#endif
`;

const DRESS_PLACE = /* glsl */ `
#include <begin_vertex>
vRest = REST;
#ifdef HAS_PATTERN
vPattern = pattern;
#endif
vDress = vec2(surface.x, limb.w > 0.0 ? 1.0 : (limb.x != 0.0 ? 2.0 : 0.0));
`;

// Gives a material that covers a whole person the look of skin, hair and worn cloth.
// `isDetailed` adds folds, weave and strands. `hasOwnLimbs` is for a model that is not moved by
// walkCycle.js, whose `rest` attribute says where each vertex was before it was bent. With
// `hasPattern` its `pattern` attribute says which cloth it wears, as `look.x` does in walkCycle.js.
export function dressMaterial(
  material,
  { isDetailed, hasOwnLimbs = false, hasPattern = false }
) {
  material.defines = {
    ...material.defines,
    CLOTHES: SURFACES.clothes.toFixed(1),
    CLOTH: SURFACES.cloth.toFixed(1),
    SECOND_CLOTH: SURFACES.second.toFixed(1),
    SKIN: SURFACES.skin.toFixed(1),
    HAIR: SURFACES.hair.toFixed(1),
    PLAIN_SCARF: SURFACES.plainScarf.toFixed(1),
    FLOWER_SCARF: SURFACES.flowerScarf.toFixed(1),
    DOTTED_SCARF: SURFACES.dottedScarf.toFixed(1),
    STRIPED_SCARF: SURFACES.stripedScarf.toFixed(1),
    GLOSSY: SURFACES.glossy.toFixed(1)
  };
  if (isDetailed) material.defines.HAS_FOLDS = '';
  if (hasOwnLimbs) material.defines.HAS_OWN_LIMBS = '';
  if (hasPattern) material.defines.HAS_PATTERN = '';
  return changeShader(material, 'dress', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', DRESS_VERTEX)
      .replace('#include <begin_vertex>', DRESS_PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', DRESS_FRAGMENT)
      .replace('#include <color_fragment>', DRESS_COLOUR)
      .replace('#include <roughnessmap_fragment>', DRESS_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', DRESS_NORMAL);
  });
}
