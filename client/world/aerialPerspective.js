import * as THREE from 'three';
import { getHorizonColours, HORIZON_STEPS } from './atmosphere.js';

// How thick the haze is at the end of the view, for red, green and blue. Air scatters blue most,
// so things turn bluish first and take on the colour of the horizon later.
const THICKNESS = [2.1, 2.5, 3.1];
// From this share of the view on, everything runs into the sky, because it is cut off after that.
const FADE_OUT_FROM = 0.72;
const COLOURS = HORIZON_STEPS + 1;

// Every material reads these same two arrays, because three.js copies a uniform's value for each
// material but not what is inside a typed array.
const hazeColours = new Float32Array(COLOURS * 3);
const hazeSun = new Float32Array([0, 1]);

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vHazeView;
uniform vec3 hazeColours[${COLOURS}];
uniform vec2 hazeSun;
`;

const FRAGMENT = /* glsl */ `
#ifdef USE_FOG
{
  // Multiplied from the left, the matrix turns the view back into directions of the world.
  vec3 hazeView = (vec4(vHazeView, 0.0) * viewMatrix).xyz;
  float hazeShare = length(vHazeView) / fogFar;
  vec2 hazeFlat = hazeView.xz / max(length(hazeView.xz), 0.001);
  // The same as pickHorizonColour in atmosphere.js.
  float hazePlace = sqrt(clamp((1.0 - dot(hazeFlat, hazeSun)) / 2.0, 0.0, 1.0))
    * ${HORIZON_STEPS.toFixed(1)};
  int hazeStep = min(${HORIZON_STEPS - 1}, int(hazePlace));
  vec3 hazeColour = mix(
    hazeColours[hazeStep], hazeColours[hazeStep + 1], hazePlace - float(hazeStep));
  #ifdef IS_ADDED_LIGHT
    // Light on top of the picture only gets weaker, as the haze is in the picture already.
    hazeColour = vec3(0.0);
  #endif
  // The square keeps the air close by clear.
  vec3 hazeAmount = 1.0 - exp(-vec3(${THICKNESS.map((value) => value.toFixed(2)).join(', ')})
    * hazeShare * hazeShare);
  hazeAmount = max(hazeAmount, vec3(smoothstep(${FADE_OUT_FROM.toFixed(2)}, 0.98, hazeShare)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColour, hazeAmount);
}
#endif
`;

// Aerial perspective: scattered light fills the air between the eye and distant things, bluish at
// first, and brighter towards the sun. It replaces the plain fog of three.js, in every material
// that has fog, so call it once before any material is drawn. The scene still needs a THREE.Fog,
// whose `far` is where everything has turned into sky.
export function enableAerialPerspective() {
  const { ShaderChunk, ShaderLib, UniformsLib } = THREE;
  if (UniformsLib.fog.hazeColours) return;
  const declared = 'varying float vFogDepth;';
  for (const [name, replacement] of [
    ['fog_pars_vertex', 'varying vec3 vHazeView;'],
    ['fog_pars_fragment', FRAGMENT_PARS]
  ]) {
    if (!ShaderChunk[name].includes(declared))
      throw new Error('three.js fog has changed');
    ShaderChunk[name] = ShaderChunk[name].replace(declared, replacement);
  }
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n  vHazeView = mvPosition.xyz;\n#endif\n';
  ShaderChunk.fog_fragment = FRAGMENT;
  const withFog = Object.values(ShaderLib).filter(({ uniforms }) => uniforms.fogFar);
  for (const uniforms of [UniformsLib.fog, ...withFog.map((shader) => shader.uniforms)]) {
    uniforms.hazeColours = { value: hazeColours };
    uniforms.hazeSun = { value: hazeSun };
  }
}

// Gives the haze the colours of a sky's horizon. The sky is the one in atmosphere.js.
export function setHaze(sky) {
  const flat = Math.hypot(sky.sun.x, sky.sun.z);
  hazeSun.set([sky.sun.x / flat, sky.sun.z / flat]);
  hazeColours.set(getHorizonColours(sky).flat());
}
