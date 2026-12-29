import * as THREE from 'three';
import { changeShader } from '../../shaderChanges.js';
import { nightfall } from '../nightfall.js';

// The number of a building has to be exactly the same all over a wall, or its rooms would sparkle.
const VERTEX_SETUP = /* glsl */ `
#include <common>
flat varying float windowHouse;
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
flat varying float windowHouse;
uniform float nightfall;
uniform vec2 windowGrid;
vec2 windowUv;
vec2 windowStepX;
vec2 windowStepY;
vec2 windowSpot;
vec4 windowLuck;

vec4 getWindowLuck(vec3 place) {
  vec4 mixed = vec4(
    dot(place, vec3(12.99, 78.23, 37.72)), dot(place, vec3(39.35, 11.14, 83.16)),
    dot(place, vec3(73.16, 52.24, 9.15)), dot(place, vec3(26.65, 61.91, 47.33)));
  return fract(sin(mixed) * 4375.5);
}

// The neighbouring bay shows another part of the picture, so the sharpness has to be given.
vec4 readWindow(sampler2D picture, vec2 step) {
  return textureGrad(picture, windowUv + step, windowStepX, windowStepY);
}
`;

// Which window of windowPictures.js this bay shows. A building keeps to one shape, but for its
// staircase, which takes the same bay on all floors, and a bathroom here and there.
const FRAGMENT_CHOICE = /* glsl */ `
vec2 windowPlace = vMapUv * windowGrid;
vec2 windowCell = floor(windowPlace);
windowSpot = windowPlace - windowCell;
windowLuck = getWindowLuck(vec3(windowCell, windowHouse));
vec4 windowHome = getWindowLuck(vec3(7.0, 3.0, windowHouse));
vec4 windowColumn = getWindowLuck(vec3(windowCell.x, 91.0, windowHouse));
vec2 windowChoice = vec2(floor(windowLuck.x * 4.0), floor(windowHome.x * 3.0));
if (abs(mod(windowCell.x, 9.0) - floor(windowHome.w * 9.0)) < 0.5) windowChoice = vec2(step(0.6, windowHome.y), 3.0);
else if (windowColumn.y < 0.1) windowChoice = vec2(2.0 + step(0.5, windowHome.z), 3.0);
float windowTurn = windowLuck.y < 0.5 ? -1.0 : 1.0;
vec2 windowInside = vec2(0.5 + (windowSpot.x - 0.5) * windowTurn, windowSpot.y);
windowUv = (vec2(windowChoice.x, windowGrid.y - 1.0 - windowChoice.y) + windowInside) / windowGrid;
windowStepX = dFdx(vMapUv) * vec2(windowTurn, 1.0);
windowStepY = dFdy(vMapUv) * vec2(windowTurn, 1.0);
`;

// Curtains are pale in the picture, and every home has its own.
const FRAGMENT_CURTAIN = /* glsl */ `
vec3 windowCloth = windowLuck.z < 0.25 ? vec3(0.78, 0.66, 0.46)
  : windowLuck.z < 0.45 ? vec3(0.42, 0.12, 0.1)
  : windowLuck.z < 0.65 ? vec3(0.2, 0.34, 0.4)
  : windowLuck.z < 0.8 ? vec3(0.62, 0.36, 0.14) : vec3(0.7, 0.7, 0.66);
float windowCurtain = readWindow(roughnessMap, vec2(0.0)).b;
diffuseColor.rgb *= mix(vec3(1.0), windowCloth, windowCurtain);
`;

// Who is at home. Rooms have a tube light, a yellow bulb, a dim lamp or a television, and most are
// dark. Against the light one sees a ceiling fan or a person, in metres from the middle of the sill.
const FRAGMENT_LIGHT = /* glsl */ `
#include <emissivemap_fragment>
if (nightfall > 0.0) {
  float windowGlass = 1.0 - smoothstep(0.2, 0.6, texelRoughness.g);
  float windowKind = fract(windowLuck.w * 5.0 + windowLuck.x);
  vec3 windowBulb = windowKind < 0.17 ? vec3(0.42, 0.65, 0.84)
    : windowKind < 0.36 ? vec3(0.8, 0.35, 0.08)
    : windowKind < 0.46 ? vec3(0.2, 0.085, 0.025)
    : windowKind < 0.52 ? vec3(0.06, 0.12, 0.3) : vec3(0.0);
  vec2 windowMetres = (windowSpot - vec2(0.5, 0.2)) * vec2(3.6, 3.1);
  float windowBlur = 0.02 + fwidth(vMapUv.y) * windowGrid.y * 3.1;
  float windowShape = 1.0;
  if (windowLuck.z < 0.42) {
    vec2 fan = abs(windowMetres - vec2(windowLuck.x - 0.5, 1.4));
    windowShape = min(fan.x * 0.06 + fan.y - 0.045, max(fan.x - 0.012, 1.4 - windowMetres.y));
    windowShape = max(windowShape, fan.x - 0.5);
  } else if (windowLuck.z < 0.62) {
    vec2 person = windowMetres - vec2((windowLuck.x - 0.5) * 0.9, 0.0);
    float body = length(vec2(person.x, max(person.y - 0.62, 0.0))) - 0.23;
    windowShape = min(length((person - vec2(0.0, 1.03)) * vec2(1.15, 1.0)) - 0.13, body);
  }
  float windowShadow = smoothstep(-windowBlur, windowBlur, windowShape);
  vec3 windowView = mix(vec3(1.0), windowCloth * 0.75, windowCurtain);
  windowView *= mix(0.06, 1.0, mix(windowShadow, 1.0, windowCurtain * 0.65));
  totalEmissiveRadiance += windowBulb * windowView * windowGlass
    * (0.6 + 0.5 * windowLuck.y) * (0.45 + 0.75 * windowSpot.y) * nightfall;
}
`;

// Makes a part of three.js read the chosen window instead of repeating the picture.
function readChosenWindow(name) {
  return THREE.ShaderChunk[name]
    .replace(/texture2D\( (\w+), v\w+Uv \+ (\w+) \)/g, 'readWindow( $1, $2 )')
    .replace(/texture2D\( (\w+), v\w+Uv \)/g, 'readWindow( $1, vec2( 0.0 ) )')
    .replace(/dFdx\( v\w+Uv \)/, 'windowStepX')
    .replace(/dFdy\( v\w+Uv \)/, 'windowStepY');
}

// Gives every bay of a wall a window of its own, and lights some of them at night. The picture shows
// `kinds` windows of each of the `shapes`. It has to be the first change to the shader, because it
// replaces parts of it. Returns the material.
export function chooseWindows(material, { kinds, shapes }) {
  return changeShader(material, 'chosen windows', (shader) => {
    shader.uniforms.nightfall = nightfall;
    shader.uniforms.windowGrid = { value: new THREE.Vector2(kinds, shapes) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwindowHouse = floor(color.r * 397.0) + floor(color.b * 211.0);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <emissivemap_fragment>', FRAGMENT_LIGHT)
      .replace(
        '#include <map_fragment>',
        FRAGMENT_CHOICE + readChosenWindow('map_fragment') + FRAGMENT_CURTAIN
      )
      .replace(
        '#include <roughnessmap_fragment>',
        readChosenWindow('roughnessmap_fragment')
      )
      .replace(
        '#include <bumpmap_pars_fragment>',
        readChosenWindow('bumpmap_pars_fragment')
      );
  });
}
