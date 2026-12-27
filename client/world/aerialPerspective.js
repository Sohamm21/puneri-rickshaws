import * as THREE from 'three';
import { getHorizonColours } from './atmosphere.js';

// How thick the haze is at the end of the view, for red, green and blue. Air scatters blue most,
// so things turn bluish first and take on the colour of the horizon later.
const THICKNESS = [2.1, 2.5, 3.1];
// From this share of the view on, everything runs into the sky, because it is cut off after that.
const FADE_OUT_FROM = 0.72;
const PARS = 'varying float vFogDepth;';

const toVector = (values) =>
  `vec3(${values.map((value) => value.toFixed(5)).join(', ')})`;

function writeFragment(sun, horizon) {
  const flat = Math.hypot(sun.x, sun.z);
  const { away, side, towards } = horizon;
  const slope = side.map((_, i) => (towards[i] - away[i]) / 2);
  const bend = side.map((middle, i) => (towards[i] + away[i]) / 2 - middle);
  return /* glsl */ `
#ifdef USE_FOG
{
  // Multiplied from the left, the matrix turns the view back into directions of the world.
  vec3 hazeView = (vec4(vHazeView, 0.0) * viewMatrix).xyz;
  float hazeShare = length(vHazeView) / fogFar;
  vec2 hazeFlat = hazeView.xz / max(length(hazeView.xz), 0.001);
  float hazeSun = dot(hazeFlat, vec2(${(sun.x / flat).toFixed(5)}, ${(sun.z / flat).toFixed(5)}));
  vec3 hazeColour = ${toVector(side)} + ${toVector(slope)} * hazeSun
    + ${toVector(bend)} * hazeSun * hazeSun;
  // The square keeps the air close by clear.
  vec3 hazeAmount = 1.0 - exp(-${toVector(THICKNESS)} * hazeShare * hazeShare);
  hazeAmount = max(hazeAmount, vec3(smoothstep(${FADE_OUT_FROM.toFixed(2)}, 0.98, hazeShare)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColour, hazeAmount);
}
#endif
`;
}

// Aerial perspective: scattered light fills the air between the eye and distant things, bluish at
// first, and brighter towards the sun. It replaces the plain fog of three.js, in every material
// that has fog, so call it once before anything is drawn. The scene still needs a THREE.Fog,
// whose `far` is where everything has turned into sky.
export function enableAerialPerspective(sun) {
  const { ShaderChunk } = THREE;
  if (ShaderChunk.fog_pars_vertex.includes('vHazeView')) return;
  for (const name of ['fog_pars_vertex', 'fog_pars_fragment']) {
    if (!ShaderChunk[name].includes(PARS)) throw new Error('three.js fog has changed');
    ShaderChunk[name] = ShaderChunk[name].replace(PARS, 'varying vec3 vHazeView;');
  }
  ShaderChunk.fog_vertex = '#ifdef USE_FOG\n  vHazeView = mvPosition.xyz;\n#endif\n';
  ShaderChunk.fog_fragment = writeFragment(sun, getHorizonColours(sun));
}
