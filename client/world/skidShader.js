import * as THREE from 'three';
import { SKID_MARKS } from '../../shared/config.js';
import { changeShader } from '../shaderChanges.js';

// Rubber on tar: nearly black, a little warm.
const COLOUR = new THREE.Color(0.008, 0.0074, 0.0069);
// Shares of the length and the lifetime of a mark after which it starts to fade.
const FADE_FROM = { length: 0.7, lifetime: 0.6 };

const VERTEX_SETUP = /* glsl */ `
#include <common>
attribute vec3 skidLook;
attribute vec2 skidAge;
uniform vec2 skidNow;
varying vec3 vSkidLook;
varying vec2 vSkidSpot;
`;

// `skidNow` and `skidAge` are the number of a row of points and the time in seconds.
const getVertexPlace = (rowCount) => /* glsl */ `
#include <begin_vertex>
vec2 skidOld = (skidNow - skidAge) / vec2(${(rowCount - 2).toFixed(1)}, ${SKID_MARKS.lifetime.toFixed(1)});
vec2 skidLeft = 1.0 - smoothstep(vec2(${FADE_FROM.length}, ${FADE_FROM.lifetime}), vec2(1.0), skidOld);
vSkidLook = vec3(skidLook.x, skidLook.y * skidLeft.x * skidLeft.y, skidLook.z);
vSkidSpot = position.xz;
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
varying vec3 vSkidLook;
varying vec2 vSkidSpot;

float getSkidDot(vec2 cell) {
  vec3 mixed = fract(vec3(cell.xyx) * 0.1031);
  mixed += dot(mixed, mixed.yzx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}

// Soft dots from 0 to 1 that turn into an even 0.5 where they get smaller than a pixel.
float getSkidGrain(vec2 spot) {
  vec2 cell = floor(spot);
  vec2 share = smoothstep(0.0, 1.0, spot - cell);
  float grain = mix(
    mix(getSkidDot(cell), getSkidDot(cell + vec2(1.0, 0.0)), share.x),
    mix(getSkidDot(cell + vec2(0.0, 1.0)), getSkidDot(cell + 1.0), share.x),
    share.y);
  vec2 size = fwidth(spot);
  return mix(grain, 0.5, smoothstep(0.3, 1.0, max(size.x, size.y)));
}
`;

// Streaks along the mark, and the stones of the tar that the rubber did not reach.
const FRAGMENT_COLOUR = /* glsl */ `
#include <color_fragment>
float skidEdge = 1.0 - smoothstep(0.7, 1.0, abs(vSkidLook.x));
float skidStreak = getSkidGrain(vec2(vSkidLook.x * 3.5 + 9.0, vSkidLook.z * 1.6));
float skidStone = getSkidGrain(vSkidSpot * 70.0);
diffuseColor.a *= vSkidLook.y * skidEdge * (0.84 + 0.16 * skidStreak) * (0.84 + 0.32 * skidStone);
`;

// A mark lies on the road whichever way round its triangles are.
const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
normal = normalize(vNormal);
`;

// The material of skidMarks.js, for marks of `rowCount` points. `now` is the number of the newest row
// and the time.
export function createSkidMaterial(rowCount, now) {
  const material = new THREE.MeshStandardMaterial({
    color: COLOUR,
    opacity: SKID_MARKS.darkness,
    roughness: 0.75,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Both sides at once, or it would take two draw calls.
    forceSinglePass: true,
    // Holds it above the road where the height of the marks is less than the depth can tell.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8
  });
  Object.assign(material.userData, { staysClean: true, castsNoShadow: true });
  return changeShader(material, 'skidMarks', (shader) => {
    shader.uniforms.skidNow = { value: now };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'
      )
      .replace('#include <begin_vertex>', getVertexPlace(rowCount));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <color_fragment>', FRAGMENT_COLOUR)
      .replace('#include <normal_fragment_begin>', FRAGMENT_NORMAL);
  });
}
