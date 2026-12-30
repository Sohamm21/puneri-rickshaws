import * as THREE from 'three';
import { VEHICLE_LIGHTS } from '../../shared/config.js';
import { TAIL_LAMP_GLOW } from '../finishes.js';
import { changeShader } from '../shaderChanges.js';

const { colour, driving, glass, bulb, bulbSize } = VEHICLE_LIGHTS.brakeGlass;

// Which part of a material is the glass of a tail lamp, as shader code: 1 for glass and 0 for anything else.
const WHOLE = { name: 'brake glass', isGlass: '1.0' };
const PAINTED = {
  name: 'painted brake glass',
  isGlass: `step(abs(vFinish.z - ${TAIL_LAMP_GLOW.toFixed(2)}), 0.1)`
};

// Adds the light of the glass, brightest before the bulb in its `middle`. The left lamp is a mirror image of the right one.
function addGlass(shader, isGlass, middle) {
  shader.uniforms.brakeColour = { value: new THREE.Color(colour) };
  shader.uniforms.brakeMiddle = middle;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vBrakePlace;')
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvBrakePlace = vec2(abs(position.x), position.y);'
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      '#include <common>\nvarying vec2 vBrakePlace;\nuniform vec3 brakeColour;\nuniform vec2 brakeMiddle;'
    )
    .replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `#include <emissivemap_fragment>
{
  vec2 fromBulb = (vBrakePlace - brakeMiddle) / ${bulbSize.toFixed(3)};
  float brightness = ${glass.toFixed(2)} + ${bulb.toFixed(2)} * exp(-dot(fromBulb, fromBulb));
  float glass = ${isGlass};
  float shining = glass * brakeLit;
  // Only the small bulb burns at night while it drives.
  totalEmissiveRadiance *= mix(1.0, ${driving.toFixed(2)}, glass);
  totalEmissiveRadiance = mix(totalEmissiveRadiance, brakeColour * brightness, shining);
  // Sunlight on top of its own light would turn it orange.
  diffuseColor.rgb *= 1.0 - 0.8 * shining;
}`
    );
}

// Lets the tail lamps of a material light up, whose bulbs are at `middle` { x, y } and on the other side as far from the
// middle of the vehicle. With `isPainted` the material has finishes.js and only its `tailLamp` parts are glass, otherwise
// all of it. Returns `setLit`, which costs nothing, and `setMiddle`.
export function lightBrakeGlass(material, middle, { isPainted = false } = {}) {
  const lit = { value: 0 };
  const place = { value: new THREE.Vector2(middle.x, middle.y) };
  const { name, isGlass } = isPainted ? PAINTED : WHOLE;
  changeShader(material, name, (shader) => {
    shader.uniforms.brakeLit = lit;
    addGlass(shader, isGlass, place);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform float brakeLit;'
    );
  });
  return {
    setLit: (isOn) => (lit.value = isOn ? 1 : 0),
    setMiddle: ({ x = 0, y }) => place.value.set(x, y)
  };
}

// The same for a painted material that draws many vehicles at once. Each copy says with its own `braking`, from
// 0 to 1, whether it is lit. Returns the material.
export function lightEachBrakeGlass(material, middle) {
  const place = { value: new THREE.Vector2(middle.x, middle.y) };
  return changeShader(material, 'brake glass of each', (shader) => {
    addGlass(shader, PAINTED.isGlass, place);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float braking;\nvarying float brakeLit;'
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nbrakeLit = braking;');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nvarying float brakeLit;'
    );
  });
}
