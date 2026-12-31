import * as THREE from 'three';
import { createRandom } from '../../shared/random.js';
import { createNoiseLayer } from '../noise.js';
import { changeShader } from '../shaderChanges.js';
import { IS_SIMPLE } from './simpleReflections.js';

const NOISE_SIZE = 256;
const NOISE_SEED = 77;
// The highest bump that a shape can bring itself, because it keeps it as a share in one byte.
export const MOST_BUMP = 0.02;
// Each colour channel holds its own pattern: broad blotches, medium stains and fine grain.
const CHANNEL_CELLS = [
  [4, 8, 16],
  [8, 16, 32, 64],
  [32, 64, 128]
];

function createNoiseTexture() {
  const random = createRandom(NOISE_SEED);
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4).fill(255);
  CHANNEL_CELLS.forEach((cellCounts, channel) => {
    const layers = cellCounts.map((cells) => createNoiseLayer(cells, random));
    const weights = layers.map((_, i) => 0.6 ** i);
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    for (let i = 0; i < NOISE_SIZE * NOISE_SIZE; i++) {
      const x = (i % NOISE_SIZE) / NOISE_SIZE;
      const y = Math.floor(i / NOISE_SIZE) / NOISE_SIZE;
      const value =
        layers.reduce((sum, layer, l) => sum + layer(x, y) * weights[l], 0) / totalWeight;
      // Blended noise bunches around the middle, so it is stretched back out.
      data[i * 4 + channel] = 255 * Math.min(1, Math.max(0, (value - 0.5) * 1.8 + 0.5));
    }
  });
  const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Shapes of many materials in one mesh say for every point how worn it is, and how much of a scan and of the light
// from a door it gets. See street/stillStreet.js.
const VERTEX_SETUP = /* glsl */ `
#include <common>
varying vec3 vWeatherPosition;
#ifdef POINT_WEAR
  attribute vec4 pointWear;
  attribute vec2 pointCoat;
  varying vec4 vPointWear;
  varying vec2 vPointCoat;
#endif
`;

const VERTEX_POSITION = /* glsl */ `
#include <project_vertex>
#ifdef POINT_WEAR
  vPointWear = pointWear;
  vPointCoat = pointCoat;
#endif
vec4 weatherPosition = vec4(transformed, 1.0);
#ifndef WEATHER_MOVES
  #ifdef USE_INSTANCING
    weatherPosition = instanceMatrix * weatherPosition;
  #endif
  weatherPosition = modelMatrix * weatherPosition;
#endif
vWeatherPosition = weatherPosition.xyz;
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
varying vec3 vWeatherPosition;
uniform sampler2D weatherNoise;
#ifdef POINT_WEAR
  varying vec4 vPointWear;
  varying vec2 vPointCoat;
  #define weatherGrime vPointWear.x
  #define weatherSplash vPointWear.y
  #define weatherBump (vPointWear.z * MOST_BUMP)
  #define weatherClouds vPointWear.w
#else
  uniform float weatherGrime;
  uniform float weatherSplash;
  uniform float weatherBump;
  uniform float weatherClouds;
#endif

float weatherHeight(vec2 spot) {
  return texture2D(weatherNoise, spot * 0.45).g * 0.55
    + texture2D(weatherNoise, spot * 1.3).b * 0.45;
}
`;

const FRAGMENT_COLOUR = /* glsl */ `
#include <color_fragment>
vec3 weatherFacing = abs(normalize(cross(dFdx(vWeatherPosition), dFdy(vWeatherPosition))));
bool isFlat = weatherFacing.y > 0.7;
vec2 weatherSpot = isFlat ? vWeatherPosition.xz
  : weatherFacing.x > weatherFacing.z ? vWeatherPosition.zy : vWeatherPosition.xy;
float weatherBroad = texture2D(weatherNoise, weatherSpot * 0.045).r - 0.5;
float weatherStain = texture2D(weatherNoise, weatherSpot * 0.23).g - 0.5;
float weatherGrain = texture2D(weatherNoise, weatherSpot * 1.3).b - 0.5;
float weatherSoft = isFlat ? 1.0 : weatherClouds;
float weatherDirt = (weatherBroad * 0.8 + weatherStain * 0.7) * weatherSoft + weatherGrain * 0.45;
if (!isFlat) {
  // Rain leaves long streaks down walls, and passing wheels throw mud at the bottom.
  float streak = texture2D(weatherNoise, weatherSpot * vec2(0.7, 0.035)).g - 0.5;
  weatherDirt += streak * 0.4 * weatherSoft;
  float splash = exp(-max(vWeatherPosition.y, 0.0) * 2.2) * (0.75 + weatherStain);
  diffuseColor.rgb = mix(
    diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.35, 0.28), splash * weatherSplash);
}
diffuseColor.rgb *= 1.0 + weatherDirt * weatherGrime;
// Dark dirt is brownish, not a plain shade of the paint below.
diffuseColor.rgb = mix(
  diffuseColor.rgb, vec3(0.2, 0.165, 0.125), clamp(-weatherDirt * weatherGrime, 0.0, 0.5) * 0.5);
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor - weatherDirt * weatherGrime * 0.25, 0.05, 1.0);
`;

// The small bumps need more looks into the noise than all the dirt.
const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#if !${IS_SIMPLE}
{
  // Glass and polished paint stay smooth.
  float unevenness = weatherBump * smoothstep(0.2, 0.6, roughnessFactor);
  float here = weatherHeight(weatherSpot);
  vec2 slope = vec2(
    weatherHeight(weatherSpot + dFdx(weatherSpot)) - here,
    weatherHeight(weatherSpot + dFdy(weatherSpot)) - here) * unevenness;
  vec3 stepX = dFdx(-vViewPosition);
  vec3 stepY = dFdy(-vViewPosition);
  vec3 acrossX = cross(stepY, normal);
  vec3 acrossY = cross(normal, stepX);
  float area = dot(stepX, acrossX) * faceDirection;
  vec3 tilt = sign(area) * (slope.x * acrossX + slope.y * acrossY);
  normal = normalize(abs(area) * normal - tilt);
}
#endif
`;

let noiseTexture = null;

// The noise that all worn surfaces share.
export function getWeatherNoise() {
  noiseTexture ??= createNoiseTexture();
  return noiseTexture;
}

// Adds stains, streaks, grain and small bumps to a material, so plain colours stop looking like
// plastic. `clouds` is how much of the large soft blotches upright faces get, from 0 to 1.
// `movesWithObject` fixes the pattern to the model, for things that drive around. With `isPerPoint`
// the shapes bring these numbers themselves.
export function weatherMaterial(
  material,
  {
    grime = 0.6,
    splash = 0.5,
    bump = 0.012,
    clouds = 1,
    movesWithObject = false,
    isPerPoint = false
  } = {}
) {
  // For stillStreet.js, which moves them into the shapes.
  material.userData.wear = { grime, splash, bump, clouds };
  const uniforms = {
    weatherNoise: { value: getWeatherNoise() },
    weatherGrime: { value: grime },
    weatherSplash: { value: splash },
    weatherBump: { value: bump },
    weatherClouds: { value: clouds }
  };
  if (movesWithObject) material.defines.WEATHER_MOVES = '';
  if (isPerPoint) {
    material.defines.POINT_WEAR = '';
    material.defines.MOST_BUMP = MOST_BUMP.toFixed(3);
  }
  return changeShader(material, 'weather', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace('#include <project_vertex>', VERTEX_POSITION);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <color_fragment>', FRAGMENT_COLOUR)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
  });
}

// Weathers every solid material in a group. Leaves, glass and clean cloth are left alone.
export function weatherGroup(group, options) {
  const materials = new Set();
  group.traverse(({ material }) => {
    if (material?.isMeshStandardMaterial) materials.add(material);
  });
  for (const material of materials) {
    const { transparent, alphaTest, userData } = material;
    if (!transparent && !alphaTest && !userData.staysClean) {
      weatherMaterial(material, options);
    }
  }
  return group;
}
