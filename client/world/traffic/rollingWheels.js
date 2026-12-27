import * as THREE from 'three';
import { changeShader } from '../../shaderChanges.js';

const DECLARE = /* glsl */ `
#include <common>
// Height and z of the axle this point turns around. A height of 0 means it is not on a wheel.
attribute vec2 axle;
// Metres this vehicle has travelled.
attribute float rolled;
vec2 roll(vec2 point) {
  float angle = -rolled / axle.x;
  return mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * point;
}
`;
const TURN_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
if (axle.x > 0.0) objectNormal.yz = roll(objectNormal.yz);
`;
const TURN_POINT = /* glsl */ `
#include <begin_vertex>
if (axle.x > 0.0) transformed.yz = axle + roll(transformed.yz - axle);
`;

// Turns the wheels of a model as it travels. Its wheels must be marked with `markWheel`.
export function makeWheelsRoll(model) {
  for (const { geometry, material } of model.children) {
    if (!geometry.attributes.axle) continue;
    changeShader(material, 'wheels', (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', DECLARE)
        .replace('#include <beginnormal_vertex>', TURN_NORMAL)
        .replace('#include <begin_vertex>', TURN_POINT);
    });
  }
  return model;
}

// Notes that a geometry belongs to a wheel whose axle is at height `y`, which is also its radius.
export function markWheel(geometry, y, z) {
  const { count } = geometry.attributes.position;
  const axles = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) axles.set([y, z], i * 2);
  return geometry.setAttribute('axle', new THREE.BufferAttribute(axles, 2));
}
