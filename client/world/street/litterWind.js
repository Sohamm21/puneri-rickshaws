import * as THREE from 'three';
import { LITTER } from '../../../shared/config.js';
import { clamp } from '../../../shared/math.js';
import { fadeBy } from '../../pixelFade.js';
import { changeShader } from '../../shaderChanges.js';

const { reach, push, lift, fullSpeed, mostVehicles } = LITTER.gust;
// How far the breeze moves the lightest pieces to and fro, in metres.
const DRIFT = 0.1;
// Only these are big enough to stir up what lies in the gutter.
const BIG_KINDS = ['bus', 'tempo'];

const VERTEX_SETUP = /* glsl */ `
#include <common>
// Middle of the piece on the ground, how light it is, and a number to tell pieces apart.
attribute vec4 piece;
uniform float litterTime;
// Place of each vehicle, and the way it goes times how strong its wind is.
uniform vec4 litterGusts[${mostVehicles}];
varying float vLitterGap;
`;
const VERTEX_MOVE = /* glsl */ `
#include <begin_vertex>
vLitterGap = distance(cameraPosition.xz, piece.xy);
if (piece.z > 0.0) {
  // Leaves and paper creep along the kerb even when nobody passes.
  float drift = litterTime * 0.4 + piece.w * 47.0;
  transformed.xz += vec2(sin(drift), cos(drift * 1.5)) * (piece.z * piece.z * ${DRIFT.toFixed(2)});
  vec2 drag = vec2(0.0);
  for (int i = 0; i < ${mostVehicles}; i++) {
    float gap = distance(piece.xy, litterGusts[i].xy);
    drag += litterGusts[i].zw * (1.0 - smoothstep(0.4, ${reach.toFixed(2)}, gap));
  }
  float strength = min(1.0, length(drag)) * piece.z;
  float flutter = 0.6 + 0.4 * sin(litterTime * 7.0 + piece.w * 6.283);
  transformed.xz += drag * piece.z * ${push.toFixed(2)};
  transformed.y += strength * flutter * ${lift.toFixed(2)};
}
`;

// Lets litter fade out far away and move in the wind of vehicles. Returns a function that is told
// every frame where the rickshaw and the vehicles of the traffic are.
export function addLitterWind(material, road) {
  const time = { value: 0 };
  const gusts = {
    value: Array.from({ length: mostVehicles }, () => new THREE.Vector4())
  };
  changeShader(material, 'litter', (shader) => {
    shader.uniforms.litterTime = time;
    shader.uniforms.litterGusts = gusts;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace('#include <begin_vertex>', VERTEX_MOVE);
    const [from, to] = LITTER.fade.map((distance) => distance.toFixed(1));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLitterGap;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float litterVisibility = 1.0 - smoothstep(${from}, ${to}, vLitterGap);
${fadeBy('litterVisibility')}`
      );
  });

  function setGust(gust, { x, z, yaw }, speed) {
    const strength = clamp(speed / fullSpeed, -1, 1);
    gust.set(x, z, -Math.sin(yaw) * strength, -Math.cos(yaw) * strength);
  }

  return function update(rickshaw, dt, vehicles) {
    // Starts again before the number gets too big for the graphics card to be exact.
    time.value = (time.value + dt) % (Math.PI * 200);
    const { distance } = road.nearest(rickshaw.x, rickshaw.z);
    const isNear = (vehicle) =>
      BIG_KINDS.includes(vehicle.kind) &&
      !vehicle.isAway &&
      Math.abs(vehicle.distance - distance) < LITTER.fade[1];
    const near = vehicles
      .filter(isNear)
      .sort((a, b) => Math.abs(a.distance - distance) - Math.abs(b.distance - distance));
    setGust(gusts.value[0], rickshaw, rickshaw.speed ?? 0);
    for (let i = 1; i < mostVehicles; i++) {
      const vehicle = near[i - 1];
      if (vehicle) {
        const place = road.at(vehicle.distance, vehicle.offset);
        setGust(gusts.value[i], place, vehicle.velocity ?? 0);
      } else {
        gusts.value[i].set(0, 0, 0, 0);
      }
    }
  };
}
