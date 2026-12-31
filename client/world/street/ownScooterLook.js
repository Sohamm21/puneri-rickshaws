import * as THREE from 'three';
import { changeShader } from '../../shaderChanges.js';

const NAME = 'own scooter look';

// The front wheel, mudguard and handlebars of a scooter turn together around this line.
export const STEERING_Z = -0.5;

const DECLARE = /* glsl */ `
#include <common>
// 1 for the painted panels, and 1 for what turns with the handlebars.
attribute vec2 own;
// The paint of this copy, and how far its handlebars are turned left, in radians.
attribute vec4 ownLook;
vec2 steer(vec2 point) {
  float turned = ownLook.w * own.y;
  return vec2(
    point.x * cos(turned) + point.y * sin(turned), point.y * cos(turned) - point.x * sin(turned));
}
`;
const TURN_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
objectNormal.xz = steer(objectNormal.xz);
`;
const TURN_POINT = /* glsl */ `
#include <begin_vertex>
const vec2 steeringAxis = vec2(0.0, ${STEERING_Z.toFixed(2)});
transformed.xz = steeringAxis + steer(transformed.xz - steeringAxis);
`;
const PAINT = /* glsl */ `
#include <color_vertex>
vColor.rgb = mix(vColor.rgb, ownLook.rgb, own.x);
`;

// Lets each copy show the paint and the steering of its own `ownLook`. Returns the material.
function showOwnLook(material) {
  return changeShader(material, NAME, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', DECLARE)
      .replace('#include <beginnormal_vertex>', TURN_NORMAL)
      .replace('#include <begin_vertex>', TURN_POINT)
      .replace('#include <color_vertex>', PAINT);
  });
}

// Notes that some shapes turn with the handlebars.
export function markSteered(geometries) {
  for (const geometry of geometries) {
    const { count } = geometry.attributes.position;
    const own = new Float32Array(count * 2).map((_, i) => i % 2);
    geometry.setAttribute('own', new THREE.BufferAttribute(own, 2));
  }
}

// Notes which part of a merged shape is painted: the one that `mergeColoured` had under `name`.
export function markPainted({ attributes, userData }, name) {
  for (const range of userData.ranges) {
    if (range.name !== name) continue;
    for (let i = range.start; i < range.start + range.count; i++)
      attributes.own.setX(i, 1);
  }
}

// Gives the models of all distances one material, with which copies can have an `ownLook` of getOwnLook. Their shadows
// follow the handlebars too.
export function shareOwnLook(models) {
  const meshes = models.flatMap(({ children }) => children);
  const material = showOwnLook(meshes[0].material);
  const shadowMaterial = showOwnLook(
    new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  );
  for (const mesh of meshes) {
    mesh.material = material;
    mesh.customDepthMaterial = shadowMaterial;
  }
}

const paint = new THREE.Color();

// The numbers for the `ownLook` of a copy.
export const getOwnLook = ({ colour, steering }) => [
  ...paint.set(colour).toArray(),
  steering
];
