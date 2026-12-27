import * as THREE from 'three';
import { changeShader } from '../../shaderChanges.js';
import { nightfall } from '../nightfall.js';

// Share of the rooms where somebody is at home.
const LIT_SHARE = 0.42;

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
`;

// Which bay and floor of the wall this is, and a number for it from 0 to 1. The colour of the wall
// is part of that number, so two buildings do not have the same rooms lit.
const FRAGMENT_CELL = /* glsl */ `
#include <emissivemap_fragment>
vec2 windowCell = floor(vMapUv * windowGrid);
vec2 windowSpot = fract(vMapUv * windowGrid);
float windowLuck = fract(
  sin(dot(vec3(windowCell, windowHouse), vec3(12.99, 78.23, 37.72))) * 4375.5);
`;

const LIGHT = {
  // The glass is what is smooth. Some rooms have a warm bulb and others a white tube, and it gets
  // darker towards the floor.
  rooms: /* glsl */ `
float windowGlass = 1.0 - smoothstep(0.2, 0.6, roughnessFactor);
vec3 windowBulb = mix(vec3(1.0, 0.6, 0.26), vec3(0.72, 0.86, 1.0), step(0.7, fract(windowLuck * 7.0)));
totalEmissiveRadiance += windowBulb * windowGlass * step(windowLuck, ${LIT_SHARE})
  * (0.25 + 0.75 * fract(windowLuck * 23.0)) * (0.35 + 0.75 * windowSpot.y) * nightfall;
`,
  // Every other bay is an open shop, and those between have their shutters down.
  shops: /* glsl */ `
vec2 shopEdge = smoothstep(vec2(0.07, 0.0), vec2(0.09, 0.01), windowSpot)
  * (1.0 - smoothstep(vec2(0.91, 0.75), vec2(0.93, 0.77), windowSpot));
totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.5) * 3.2
  * mod(windowCell.x, 2.0) * shopEdge.x * shopEdge.y * nightfall;
`
};

// Lights some of the windows on a wall at night. Its picture shows `bays` by `floors` of them, and
// `kind` is one of LIGHT. Returns the material.
export function lightWindows(material, { bays, floors, kind }) {
  return changeShader(material, `lit ${kind}`, (shader) => {
    shader.uniforms.nightfall = nightfall;
    shader.uniforms.windowGrid = { value: new THREE.Vector2(bays, floors) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwindowHouse = floor(color.r * 97.0);'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <emissivemap_fragment>', FRAGMENT_CELL + LIGHT[kind]);
  });
}
