import * as THREE from 'three';
import { SHOP_LIGHT } from '../../../shared/config.js';
import { changeShader } from '../../shaderChanges.js';
import { createGlowPoints } from '../glowPoints.js';
import { getNightfallFor, nightfall } from '../nightfall.js';
import { createRod, paint } from './stallParts.js';

// Where the bulb hangs in a stall, and the tin shade above it.
const BULB = { x: 0.3, y: 1.82, z: 0.1, radius: 0.036 };
const SHADE = { radius: 0.14, height: 0.09, tint: 0x3d6b58 };
// The wire goes up to the roof, and along it to the back.
const WIRE = { tint: 0x141416, radius: 0.009, roof: 2.24, back: [-0.58, 2.15, 1.02] };
// Brighter than white, so it is the brightest thing of a stall.
const BULB_TINT = [1.5, 1.4, 1.2];
const LIGHT = { colour: [1, 0.62, 0.3], strength: 2.2 };
const GLOW = { colour: 0xffb45e, size: 1.9, strength: 0.8 };

// A bulb with its shade, holder and wire, which ends at `back`.
export function createBulb(back = WIRE.back) {
  const { x, y, z, radius } = BULB;
  const bulb = paint(new THREE.SphereGeometry(radius, 6, 5), 'white');
  const { color } = bulb.attributes;
  for (let i = 0; i < color.count; i++) color.setXYZ(i, ...BULB_TINT);
  const shade = new THREE.CylinderGeometry(0.025, SHADE.radius, SHADE.height, 8, 1, true);
  const shadeY = y + radius * 0.6 + SHADE.height / 2;
  const holder = shadeY + SHADE.height / 2;
  const [backX, backY, backZ] = back;
  // It sags a bit on its way to the back.
  const middle = [(x + backX) / 2, WIRE.roof - 0.13, (z + backZ) / 2];
  const wire = (from, to) => createRod(from, to, WIRE.radius, WIRE.tint);
  return [
    bulb.translate(x, y, z),
    paint(shade.translate(x, shadeY, z), 'white', SHADE.tint),
    createRod([x, holder - 0.02, z], [x, holder + 0.06, z], 0.024, WIRE.tint),
    wire([x, holder, z], [x, WIRE.roof, z]),
    wire([x, WIRE.roof, z], middle),
    wire(middle, [backX, backY, backZ])
  ];
}

const VERTEX_SETUP = /* glsl */ `
#include <common>
varying vec3 vBulbAway;
varying vec3 vBulbNormal;
`;

const VERTEX = /* glsl */ `
#include <begin_vertex>
vBulbAway = vec3(${[BULB.x, BULB.y, BULB.z].map((value) => value.toFixed(2)).join(', ')}) - transformed;
vBulbNormal = objectNormal;
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
varying vec3 vBulbAway;
varying vec3 vBulbNormal;
uniform float bulbNightfall;
uniform vec3 bulbLight;
`;

// Weaker with the square of the distance. Very close it stays below what would be plain white, and what
// faces away gets a bit of light through the cloth and from around it.
const FRAGMENT = /* glsl */ `
#include <emissivemap_fragment>
{
  float bulbFacing = dot(normalize(vBulbNormal) * faceDirection, normalize(vBulbAway));
  totalEmissiveRadiance += diffuseColor.rgb * bulbLight * bulbNightfall
    * (0.22 + 0.78 * max(0.0, bulbFacing)) / (dot(vBulbAway, vBulbAway) + 0.3);
}
`;

// Lets the bulb of each stall light its own goods and roof. It is no real lamp. Returns the material.
export function lightFromBulb(material) {
  return changeShader(material, 'bulb light', (shader) => {
    shader.uniforms.bulbNightfall = getNightfallFor(material);
    shader.uniforms.bulbLight = {
      value: new THREE.Vector3(...LIGHT.colour).multiplyScalar(LIGHT.strength)
    };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace('#include <begin_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <emissivemap_fragment>', FRAGMENT);
  });
}

// The soft glow around the bulbs of all stalls, which stand at { x, y, z, yaw }, and in its `userData`
// their light on the ground, for shopLightMap.js.
export function createBulbGlows(placements) {
  const places = placements.map(({ x, y, z, yaw }) => ({
    x: x + Math.cos(yaw) * BULB.x + Math.sin(yaw) * BULB.z,
    y: y + BULB.y,
    z: z - Math.sin(yaw) * BULB.x + Math.cos(yaw) * BULB.z
  }));
  const { points, show, setStrength } = createGlowPoints({
    count: places.length,
    colour: GLOW.colour,
    size: GLOW.size,
    isHalo: true,
    isAdded: true
  });
  show(places);
  points.onBeforeRender = () => setStrength(nightfall.value * GLOW.strength);
  points.userData.groundLights = places.map(({ x, z }) => ({
    x,
    z,
    power: SHOP_LIGHT.bulbPower,
    warmth: 1
  }));
  return points;
}
