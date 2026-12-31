import * as THREE from 'three';
import { SHOP_LIGHT } from '../../shared/config.js';
import { drawLampMap, LAMP_MAP, LAMP_REACH } from './lampMap.js';
import { drawShopLightMap } from './shopLightMap.js';

// Metres above the road.
export const LAMP_HEIGHT = 6.9;
// The amber of old sodium lamps.
const COLOUR = [1, 0.43, 0.12];
const STRENGTH = 3.8;
// They are switched on when it is darker than this, and not while the sun still shines.
const ON_FROM = 0.5;
const SHADE_PIXELS = 768;
// Shops have warm bulbs or white tubes, as in roomShader.js. Out here both are warmer than there, on
// purpose: the white one would look grey on the footpath, and the evening should feel warm.
const BULB = [1, 0.6, 0.27];
const TUBE = [1, 0.86, 0.68];
const toVec3 = (colour) => `vec3(${colour.map((value) => value.toFixed(3)).join(', ')})`;
const LAMP_PIXELS = LAMP_MAP.width * LAMP_MAP.depth * 4;
// Keeps half a pixel away from the other half of the texture.
const HALF_EDGE = (0.5 / (LAMP_MAP.depth * 2)).toFixed(7);

// The lamplight is in the first half, and the light from shops in the second one. They share a
// texture, because phones allow only 16 of them in a material.

const texture = new THREE.DataTexture(
  new Uint8Array(LAMP_PIXELS * 2),
  LAMP_MAP.width,
  LAMP_MAP.depth * 2
);
texture.magFilter = THREE.LinearFilter;
texture.minFilter = THREE.LinearFilter;
// Shared by every material, like the colours in aerialPerspective.js. The texture is in a list
// because three.js would give each material its own copy otherwise.
// The second one is a picture of the shadows in this light, drawn by lampShadows.js. Red is how much
// of the light is gone.
export const lampShade = new THREE.WebGLRenderTarget(SHADE_PIXELS, SHADE_PIXELS, {
  format: THREE.RedFormat,
  depthBuffer: false,
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
  anisotropy: 4
});
const lampMaps = [texture, lampShade.texture];
// The corner of the map in the world, and 1 divided by its size.
const lampArea = new Float32Array([0, 0, 1, 1]);
// How bright the street lamps are, and the light from the shops.
const lampLevel = new Float32Array(2);
// The corner of the picture of the shadows in the world, and 1 divided by its size.
const lampShadeArea = new Float32Array(3);

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D lampMaps[2];
uniform vec4 lampArea;
uniform vec3 lampShadeArea;
uniform vec2 lampLevel;
`;

const FRAGMENT = /* glsl */ `
#ifdef USE_FOG
if (max(lampLevel.x, lampLevel.y) > 0.0) {
  // Multiplied from the left, the matrix turns the view back into directions of the world.
  vec3 lampSpot = (vec4(vHazeView, 0.0) * viewMatrix).xyz + cameraPosition;
  vec3 lampNormal = (vec4(normal, 0.0) * viewMatrix).xyz;
  vec2 lampPlace = clamp((lampSpot.xz - lampArea.xy) * lampArea.zw, 0.0, 1.0) * vec2(1.0, 0.5);
  vec4 lampFound = texture2D(lampMaps[0], vec2(lampPlace.x, min(lampPlace.y, 0.5 - ${HALF_EDGE})));
  vec2 lampAway = (lampFound.xy * 2.0 - 1.0) * ${LAMP_REACH.toFixed(1)};
  vec3 lampRay = normalize(
    vec3(lampAway.x, ${LAMP_HEIGHT.toFixed(1)} - lampSpot.y, lampAway.y) + 0.001);
  vec2 lampShadeSpot = (lampSpot.xz - lampShadeArea.xy) * lampShadeArea.z;
  vec2 lampShadeEdge = min(lampShadeSpot, 1.0 - lampShadeSpot);
  // The shadows lie on the road, the kerbs and the footpath, and end where their picture does.
  float lampOpen = 1.0 - texture2D(lampMaps[1], lampShadeSpot).r
    * smoothstep(0.0, 0.1, min(lampShadeEdge.x, lampShadeEdge.y))
    * (1.0 - smoothstep(0.25, 0.6, lampSpot.y));
  // Some light comes from the street around, so shadows and the dark side of things are not black.
  // What casts a shadow blocks a part of that too.
  float lampFacing = 0.15 * (0.3 + 0.7 * lampOpen) + 0.85 * lampOpen * max(0.0, dot(lampNormal, lampRay));
  // The heads shine downwards. Only the leaves around them catch some light too.
  float lampBelow = 1.0 - smoothstep(-0.5, 2.2, lampSpot.y - ${LAMP_HEIGHT.toFixed(1)});
  reflectedLight.directDiffuse += material.diffuseColor
    * ${toVec3(COLOUR)}
    * (lampLevel.x * lampFound.z * lampFound.z * lampFacing * lampBelow);

  // Its height counts for the direction only: the map knows how bright it is at the ground.
  vec4 shopFound = texture2D(
    lampMaps[0], vec2(lampPlace.x, max(lampPlace.y + 0.5, 0.5 + ${HALF_EDGE})));
  vec2 shopAway = (shopFound.xy * 2.0 - 1.0) * ${SHOP_LIGHT.reach.toFixed(1)};
  vec3 shopRay = normalize(
    vec3(shopAway.x, ${SHOP_LIGHT.height.toFixed(1)} - lampSpot.y, shopAway.y) + 0.001);
  float shopFacing = 0.12 + 0.88 * max(0.0, dot(lampNormal, shopRay));
  float shopBelow = 1.0 - smoothstep(
    ${SHOP_LIGHT.top.map((value) => value.toFixed(1)).join(', ')}, lampSpot.y);
  reflectedLight.directDiffuse += material.diffuseColor
    * mix(${toVec3(BULB)}, ${toVec3(TUBE)}, shopFound.a)
    * (lampLevel.y * shopFound.z * shopFound.z * shopFacing * shopBelow);
}
#endif
`;

// Lets the street lamps light everything around them, in every material that is lit and has fog.
// A real light for each lamp would be far too slow, so all of them are one small map. Call it once,
// after enableAerialPerspective, which provides `vHazeView`, and before any material is drawn.
export function enableLampLight() {
  const { ShaderChunk, ShaderLib, UniformsLib } = THREE;
  if (UniformsLib.fog.lampMaps) return;
  ShaderChunk.lights_pars_begin = FRAGMENT_PARS + ShaderChunk.lights_pars_begin;
  ShaderChunk.lights_fragment_end += FRAGMENT;
  const withFog = Object.values(ShaderLib).filter(({ uniforms }) => uniforms.fogFar);
  for (const uniforms of [UniformsLib.fog, ...withFog.map((shader) => shader.uniforms)]) {
    uniforms.lampMaps = { value: lampMaps };
    uniforms.lampArea = { value: lampArea };
    uniforms.lampLevel = { value: lampLevel };
    uniforms.lampShadeArea = { value: lampShadeArea };
  }
}

// Puts lamps at these places, given as { x, z } of their heads.
export function placeLampLight(heads) {
  const pixels = texture.image.data.subarray(0, LAMP_PIXELS);
  const { x, z, width, depth } = drawLampMap(pixels, heads, LAMP_HEIGHT);
  lampArea.set([x, z, 1 / width, 1 / depth]);
  texture.needsUpdate = true;
}

// Puts the light from open shops and stalls on the ground in front of them, as described in
// shopLightMap.js. Call it after placeLampLight, whose part of the world it shares.
export function placeShopLight(lights) {
  const [x, z, perWidth, perDepth] = lampArea;
  const area = { x, z, width: 1 / perWidth, depth: 1 / perDepth };
  drawShopLightMap(texture.image.data.subarray(LAMP_PIXELS), lights, area, LAMP_MAP);
  texture.needsUpdate = true;
}

// Says which part of the world the picture of the shadows covers: a square from its corner x, z.
export function placeLampShade(x, z, size) {
  lampShadeArea.set([x, z, 1 / size]);
}

// Takes all shadows out of the light: without a size the picture covers nothing, as before it was first placed.
export function removeLampShade() {
  lampShadeArea.fill(0);
}

export function isLampLightOn() {
  return lampLevel[0] > 0;
}

// Switches the lamps on when it gets dark, and the light from shops with them, which already shows a
// little at golden hour. Returns how bright the lamps are, from 0 to 1.
export function setLampLight(nightfall) {
  const level = nightfall > ON_FROM ? nightfall : 0;
  lampLevel[0] = level * STRENGTH;
  lampLevel[1] = nightfall * SHOP_LIGHT.strength;
  return level;
}
