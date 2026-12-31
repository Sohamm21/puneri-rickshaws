import * as THREE from 'three';
import { changeShader } from '../shaderChanges.js';
import { SHEEN_LIGHT, SHEEN_SETUP } from './roadSheen.js';
import { SCANS } from './scans.js';
import { IS_SIMPLE } from './simpleReflections.js';

// Splat mapping: one picture says how much of each layer lies where, and every pixel mixes the
// layers by it. So dust fades into tar, instead of one surface ending in a straight line.
//
// `channel` is the part of the picture that belongs to a layer, and `scan` its surface; without
// one it keeps the bumps of what is below. `softness` goes from 0 for a sharp edge to 0.5, and
// `raggedness` says how much stains and grain eat into that edge. `smoothing` is how far a layer fills
// up the grain of what is below, and `polish` how much it shines under the lamps, both from 0 to 1.
export const LAYERS = {
  wear: {
    channel: 'b',
    colour: 0x272729,
    roughness: 0.66,
    softness: 0.4,
    raggedness: 0.3,
    smoothing: 0.55,
    polish: 1
  },
  // Drips in the middle of a lane. They share a channel with concrete, which is only beside the road.
  oil: {
    channel: 'a',
    colour: 0x211e1b,
    roughness: 0.7,
    softness: 0.35,
    raggedness: 1.3,
    smoothing: 0.3,
    polish: 0.5
  },
  freshTar: {
    channel: 'g',
    colour: 0x262627,
    roughness: 0.86,
    softness: 0.12,
    raggedness: 0.5,
    polish: 0.35
  },
  concrete: {
    channel: 'a',
    scan: 'paving',
    colour: 0x7f796d,
    roughness: 0.95,
    softness: 0.12,
    raggedness: 0.7
  },
  dust: {
    channel: 'r',
    scan: 'plaster',
    colour: 0x7d6f5b,
    roughness: 1,
    softness: 0.4,
    raggedness: 1.1
  }
};

// How much tar shines where no wheels have polished it.
const PLAIN_POLISH = 0.15;

const VERTEX_SETUP = /* glsl */ `
#include <common>
attribute vec2 splatSpot;
varying vec2 vSplatSpot;
`;

const FRAGMENT_MIX = /* glsl */ `
vec4 splat = texture2D(splatMap, vSplatSpot);
// Dirt settles in the hollows of the surface below, which are its dark spots.
float splatEdge = weatherStain * 0.9 + weatherGrain * 0.7 + (1.0 - scanTint.g) * 0.5;
vec2 splatSlope = vec2(0.0);
float tarPolish = ${PLAIN_POLISH.toFixed(3)};
`;

// Tar that is driven on has few of the large brown clouds that weathering.js draws.
const FRAGMENT_EVEN = /* glsl */ `
diffuseColor.rgb = mix(
  diffuseColor.rgb, diffuse * mix(vec3(1.0), scanTint, 0.9) * (1.0 + weatherDirt * 0.25), 0.75);
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + mat3(viewMatrix) * vec3(splatSlope.x, 0.0, splatSlope.y));
`;

const toFloat = (value) => value.toFixed(3);

// Shader code that lays one layer over what is there already. `strength` is the most it covers.
function writeLayer(name, strength) {
  const { channel, scan, roughness, softness, raggedness } = LAYERS[name];
  const { smoothing = 0, polish = 0 } = LAYERS[name];
  const lines = [
    `float amount = splat.${channel};`,
    // The edge is only ragged where the picture is undecided, so clean spots stay clean.
    `amount += splatEdge * ${toFloat(raggedness)} * 4.0 * amount * (1.0 - amount);`,
    `amount = ${toFloat(strength)} * smoothstep(${toFloat(0.5 - softness)}, ${toFloat(0.5 + softness)}, amount);`,
    scan
      ? `vec3 tint = texture2D(${name}Colour, weatherSpot / ${name}Size).rgb / ${name}Average;`
      : `vec3 tint = mix(scanTint, vec3(1.0), ${toFloat(smoothing)});`,
    `diffuseColor.rgb = mix(diffuseColor.rgb, ${name}Paint * tint * (1.0 + weatherDirt * 0.4), amount);`,
    `roughnessFactor = mix(roughnessFactor, ${toFloat(roughness)}, amount);`,
    `tarPolish = mix(tarPolish, ${toFloat(polish)}, amount);`
  ];
  if (scan) {
    lines.push(
      `#if !${IS_SIMPLE}`,
      `vec2 slope = texture2D(${name}Normal, weatherSpot / ${name}Size).xy * 2.0 - 1.0;`,
      'splatSlope = mix(splatSlope, slope, amount);',
      '#endif',
      // The bumps of the surface below disappear under it.
      'scanShare *= 1.0 - amount;'
    );
  } else if (smoothing > 0) {
    lines.push(`scanShare *= 1.0 - amount * ${toFloat(smoothing)};`);
  }
  return `{\n  ${lines.join('\n  ')}\n}`;
}

function declareUniforms(name) {
  const paint = `uniform vec3 ${name}Paint;`;
  if (!LAYERS[name].scan) return paint;
  return [
    paint,
    `uniform sampler2D ${name}Colour;`,
    `uniform sampler2D ${name}Normal;`,
    `uniform vec2 ${name}Size;`,
    `uniform vec3 ${name}Average;`
  ].join('\n');
}

function createUniforms(name, scans) {
  const { colour, scan } = LAYERS[name];
  const uniforms = { [`${name}Paint`]: { value: new THREE.Color(colour) } };
  if (!scan) return uniforms;
  const { size, average } = SCANS[scan];
  return {
    ...uniforms,
    [`${name}Colour`]: { value: scans[scan].colour },
    [`${name}Normal`]: { value: scans[scan].normal },
    [`${name}Size`]: { value: new THREE.Vector2(...size) },
    [`${name}Average`]: { value: new THREE.Color(average) }
  };
}

// Says which layers can lie on a material, as { name: strength }. Its geometry needs `splatSpot`,
// the place of each point in the splat picture. Returns the material.
export function chooseSplat(material, layers) {
  material.userData.splat = layers;
  return material;
}

function addSplat(material, splatMap, scans) {
  const { splat } = material.userData;
  // The order of LAYERS, so dust always lies on top.
  const names = Object.keys(LAYERS).filter((name) => name in splat);
  const uniforms = Object.assign(
    { splatMap: { value: splatMap } },
    ...names.map((name) => createUniforms(name, scans))
  );
  const setup = `#include <common>\nvarying vec2 vSplatSpot;\nuniform sampler2D splatMap;\n${names
    .map(declareUniforms)
    .join('\n')}\n${SHEEN_SETUP}`;
  const layers = names.map((name) => writeLayer(name, splat[name]));
  const mix = ['wear' in splat ? FRAGMENT_EVEN : '', ...layers].join('\n');
  // Each choice of layers is a shader of its own, so the choice is part of the name.
  changeShader(material, `splat ${JSON.stringify(splat)}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSplatSpot = splatSpot;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', setup)
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n${FRAGMENT_MIX}${mix}`
      )
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace('#include <lights_fragment_end>', SHEEN_LIGHT);
  });
}

// Lays the layers on every material in a group that chose some. The scans must be applied first,
// because the layers go on top of them.
export function applySplats(group, splatMap, scans) {
  const materials = new Set();
  group.traverse(({ material }) => {
    if (material?.userData?.splat) materials.add(material);
  });
  for (const material of materials) addSplat(material, splatMap, scans);
}
