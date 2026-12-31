import * as THREE from 'three';
import { getNightfallFor } from './world/nightfall.js';
import { changeShader } from './shaderChanges.js';

// How bright tail lamps shine at night. No other part has the same number, so brakeGlass.js knows them by it.
export const TAIL_LAMP_GLOW = 2.5;

// Anything that glows less than this only keeps its colour in the shade, and does so by day as well.
const STEADY_GLOW = 0.1;

// How the parts of a model reflect light, by the name of the part, as [roughness, metalness].
// Roughness goes from 0 for a mirror to 1 for chalk, and metalness is 1 for bare metal. Lamps have a
// third number, which is how bright they shine at night. Below 0 it is how much clear lacquer lies on
// top, which mirrors the sky above metal flakes.
const FINISHES = {
  body: [0.3, 0],
  paint: [0.1, 0],
  metallicPaint: [0.4, 0.55, -1],
  plastic: [0.7, 0],
  lampGlass: [0.05, 0.4],
  gloss: [0.09, 0],
  glass: [0.06, 0],
  chrome: [0.14, 1],
  mirror: [0.03, 1],
  steel: [0.38, 0.9],
  silver: [0.42, 0.85],
  metal: [0.42, 0.85],
  metalDark: [0.5, 0.7],
  rim: [0.34, 0.85],
  silencer: [0.3, 0.9],
  engine: [0.55, 0.7],
  rail: [0.45, 0.6],
  iron: [0.6, 0.5],
  tin: [0.55, 0.5],
  sheet: [0.5, 0.7],
  tyre: [0.93, 0],
  seat: [0.55, 0],
  black: [0.6, 0],
  plate: [0.45, 0],
  lamp: [0.1, 0, 3],
  tailLamp: [0.14, 0, TAIL_LAMP_GLOW],
  streetLight: [0.3, 0, 3],
  bulb: [0.3, 0, 3],
  indicator: [0.14, 0],
  unlit: [0.12, 0],
  granite: [0.25, 0],
  marble: [0.3, 0]
};

// For shapes that keep their finish as shares in single bytes, see stillMaterials.js: the glow goes from -1 to this
// much less one.
export const GLOW_RANGE = 5;

// Whether any of the parts named has a finish of its own.
export function hasFinishes(names) {
  return names.some((name) => name in FINISHES);
}

// Mirrors the surroundings in the lacquer, more so at a flat angle.
const LACQUER = /* glsl */ `
#include <lights_fragment_end>
#if defined(USE_ENVMAP) && defined(STANDARD)
if (lacquer > 0.0) {
  float facing = saturate(dot(geometryNormal, geometryViewDir));
  float mirrored = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
  reflectedLight.indirectSpecular +=
    lacquer * mirrored * getIBLRadiance(geometryViewDir, geometryNormal, 0.05);
}
#endif
`;

// Gives every point of a part its finish. Parts that are not listed are plain, with `roughness`.
export function setFinish(geometry, name, roughness) {
  const [rough, metal, glow = 0] = FINISHES[name] ?? [roughness, 0];
  const { count } = geometry.attributes.position;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) values.set([rough, metal, glow], i * 3);
  return geometry.setAttribute('finish', new THREE.BufferAttribute(values, 3));
}

// Makes a material use the finish of each point instead of one for the whole mesh.
export function useFinishes(material) {
  return changeShader(material, 'finishes', (shader) => {
    shader.uniforms.nightfall = getNightfallFor(material);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 finish;\nvarying vec3 vFinish;'
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFinish = finish;
        #ifdef POINT_WEAR
          vFinish.z = finish.z * ${GLOW_RANGE.toFixed(1)} - 1.0;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vFinish;\nuniform float nightfall;'
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = vFinish.x;'
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = vFinish.y;\nfloat lacquer = max(-vFinish.z, 0.0);'
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float glow = max(vFinish.z, 0.0);
        totalEmissiveRadiance += diffuseColor.rgb * glow * (glow < ${STEADY_GLOW.toFixed(1)} ? 1.0 : nightfall);`
      )
      .replace('#include <lights_fragment_end>', LACQUER);
  });
}
