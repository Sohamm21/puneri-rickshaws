import { changeShader } from '../../shaderChanges.js';

// Metres above the road of the line that a body on springs turns around.
const CENTRE_HEIGHT = 0.3;

const DECLARE = /* glsl */ `
#include <common>
// From rollingWheels.js, and 0 for everything that is not on a wheel.
attribute vec2 axle;
// Radians nose up and right side up.
attribute vec2 sway;
`;
// The angles are so small that this is as good as turning.
const LEAN = /* glsl */ `
#include <begin_vertex>
if (axle.x == 0.0) {
  transformed += cross(
    vec3(sway.x, 0.0, sway.y), transformed - vec3(0.0, ${CENTRE_HEIGHT}, 0.0));
}
`;

// Lets the body of a parked car lean above its wheels, which stay on the road. Its instances need
// `isRocking`, and its wheels must be marked with `markWheel`.
export function letBodyRock(model) {
  for (const { material } of model.children) {
    // The soft shadow lies on the road.
    if (material.transparent) continue;
    changeShader(material, 'rocking', (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', DECLARE)
        .replace('#include <begin_vertex>', LEAN);
    });
  }
  return model;
}
