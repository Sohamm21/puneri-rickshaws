import * as THREE from 'three';
import { HARMONICS, readInShader } from './harmonics.js';
import { CHOOSE_SIZE } from './reflectionCube.js';

// Shared by every material, like the colours in aerialPerspective.js.
const surroundingLight = new Float32Array(HARMONICS * 3);

// For an #if in other shader code that leaves out what hardly shows on a small screen. It is true for a material
// that is lit in the simple way.
export const IS_SIMPLE = '(defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE))';

const PARS = /* glsl */ `
#if ${IS_SIMPLE}
uniform vec3 surroundingLight[${HARMONICS}];
#endif
`;

const DIFFUSE = /* glsl */ `
vec3 worldNormal = (vec4(normal, 0.0) * viewMatrix).xyz;
return PI * envMapIntensity * max(${readInShader('surroundingLight', 'worldNormal')}, vec3(0.0));
`;

const MIRRORED = /* glsl */ `
vec3 mirroredWay = normalize(mix(reflect(-viewDir, normal), normal, roughness * roughness));
mirroredWay = (vec4(mirroredWay, 0.0) * viewMatrix).xyz;
return envMapIntensity * textureLod(envMap, mirroredWay, ${CHOOSE_SIZE}).rgb;
`;

// Replaces code of three.js that has to be there.
function replace(chunk, before, after) {
  const { ShaderChunk } = THREE;
  if (!ShaderChunk[chunk].includes(before))
    throw new Error('three.js surroundings have changed');
  ShaderChunk[chunk] = ShaderChunk[chunk].replace(before, () => after);
}

// A cheap way to light things by the surroundings, for graphics cards that are too slow for the one of three.js, which
// looks up to four times into a picture that it has to unfold first. Here the light on matt surfaces comes from
// nine colours, and what a surface mirrors from one look into a cube.
//
// A material gets it when scene.environment is a cube of reflectionCube.js, and the usual one with a picture of
// PMREMGenerator. three.js keeps a shader for each, so it can change between them at once when both are there. In
// its own code this place is empty: it never has a cube there. Call this once, before any material is drawn.
export function enableSimpleReflections() {
  const { ShaderChunk, ShaderLib } = THREE;
  if (ShaderLib.standard.uniforms.surroundingLight) return;
  const name = 'envmap_physical_pars_fragment';
  // The first one is for matt surfaces and the second one for what is mirrored.
  for (const code of [DIFFUSE, MIRRORED]) replace(name, 'return vec3( 0.0 );', code);
  ShaderChunk[name] = PARS + ShaderChunk[name];
  replace(
    'lights_fragment_maps',
    'defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )',
    'defined( STANDARD )'
  );
  for (const { uniforms } of [ShaderLib.standard, ShaderLib.physical])
    uniforms.surroundingLight = { value: surroundingLight };
}

// Sets the light on matt surfaces, as measured by harmonics.js.
export function setSurroundingLight(harmonics) {
  surroundingLight.set(harmonics);
}
