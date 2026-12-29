import * as THREE from 'three';
import { POTHOLES } from '../../../shared/config.js';
import { changeShader } from '../../shaderChanges.js';
import { GRIT_SIZE } from './gritTexture.js';
import { STORED, TILE } from './potholeAtlas.js';

// How often a line of sight is checked on its way down into a hole.
const STEPS = 12;
const SHADE_STEPS = 5;

const toFloat = (value) => value.toFixed(4);

function toColour(value) {
  const { r, g, b } = new THREE.Color(value);
  return `vec3(${[r, g, b].map(toFloat).join(', ')})`;
}

const COLOURS = Object.entries({
  FRESH_BREAK: 0x211f1d,
  OLD_BREAK: 0x3a3734,
  CRACK: 0x1b1917,
  CRUSHED_STONE: 0x5f594f,
  DUST: 0x8b7f6d,
  PALE_DUST: 0xa99a80,
  DARK_STONE: 0x3b3936,
  PALE_STONE: 0x918a7e
})
  .map(([name, value]) => `const vec3 ${name} = ${toColour(value)};`)
  .join('\n');

const VERTEX_SETUP = /* glsl */ `
#include <common>
attribute vec2 holeSpot;
attribute vec2 holeTile;
attribute vec2 holeFacing;
attribute vec2 holeSize;
varying vec2 vHoleSpot;
varying vec2 vHoleTile;
varying vec2 vHoleFacing;
varying vec2 vHoleSize;
varying vec3 vHoleRay;
`;

const VERTEX_PLACE = /* glsl */ `
#include <begin_vertex>
vHoleSpot = holeSpot;
vHoleTile = holeTile;
vHoleFacing = holeFacing;
vHoleSize = holeSize;
vec3 holeRay = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
vHoleRay = vec3(
  holeRay.x * holeFacing.x - holeRay.z * holeFacing.y,
  holeRay.y,
  holeRay.x * holeFacing.y + holeRay.z * holeFacing.x);
`;

// Directions are to the right, up and back, as in shared/street/potholeShape.js.
const FRAGMENT_SETUP = /* glsl */ `
#include <common>
uniform sampler2D holeMap;
uniform sampler2D gritMap;
uniform vec2 holePerMetre;
uniform mat4 projectionMatrix;
varying vec2 vHoleSpot;
varying vec2 vHoleTile;
varying vec2 vHoleFacing;
varying vec2 vHoleSize;
varying vec3 vHoleRay;
${COLOURS}

vec4 readHole(vec2 spot, float blur) {
  return textureLod(holeMap, vHoleTile + spot * holePerMetre, blur);
}
// Metres to the broken edge, which crumbles a little. Positive in the hole.
float getHoleEdge(vec4 hole, vec2 spot) {
  float crumbs = textureLod(gritMap, spot / ${toFloat(GRIT_SIZE / 2)}, 1.0).a - 0.5;
  return (hole.g * 2.0 - 1.0) * ${toFloat(STORED.edge)} + crumbs * 0.09;
}
float getHoleDepth(vec2 spot, float blur) {
  vec4 hole = readHole(spot, blur);
  float broken = vHoleSize.y * clamp(getHoleEdge(hole, spot) / ${toFloat(POTHOLES.lipLength)}, 0.0, 1.0);
  return max(broken, hole.r * ${toFloat(STORED.depth)});
}
// Turns a direction of the hole into one of the view.
vec3 toHoleView(vec3 direction) {
  return mat3(viewMatrix) * vec3(
    direction.x * vHoleFacing.x + direction.z * vHoleFacing.y,
    direction.y,
    direction.z * vHoleFacing.x - direction.x * vHoleFacing.y);
}
`;

const FRAGMENT_COLOUR = /* glsl */ `
#include <color_fragment>
vec2 holeSpot = vHoleSpot;
vec2 holeStepX = dFdx(holeSpot);
vec2 holeStepY = dFdy(holeSpot);
float holePixel = max(1e-4, min(length(holeStepX), length(holeStepY)));
float holeBlur = clamp(log2(holePixel * ${toFloat(TILE.pixels / TILE.metres)}), 0.0, 3.0);
// Single stones only flicker when a pixel is as long as they are. From there on the hole has to
// stand out by its dark sides instead.
float holeFar = smoothstep(0.01, 0.04, max(length(holeStepX), length(holeStepY)));
vec4 hole = readHole(holeSpot, holeBlur);
float holeEdge = getHoleEdge(hole, holeSpot);
bool isInHole = holeEdge > 0.0;
float holeDrop = 0.0;
if (isInHole) {
  // Follows the line of sight down until it meets the ground.
  vec2 slide = vHoleRay.xz / max(-vHoleRay.y, 0.02);
  float above = 0.0;
  float groundAbove = getHoleDepth(holeSpot, holeBlur);
  holeDrop = vHoleSize.x;
  for (int i = 1; i <= ${STEPS}; i++) {
    float down = vHoleSize.x * float(i) / ${toFloat(STEPS)};
    float ground = getHoleDepth(holeSpot + slide * down, holeBlur);
    if (ground <= down) {
      float gapAbove = max(groundAbove - above, 0.0);
      holeDrop = mix(above, down, gapAbove / max(gapAbove + down - ground, 1e-5));
      break;
    }
    above = down;
    groundAbove = ground;
  }
  holeSpot += slide * holeDrop;
  hole = readHole(holeSpot, holeBlur);
  holeEdge = getHoleEdge(hole, holeSpot);
}

vec2 gritStepX = holeStepX / ${toFloat(GRIT_SIZE)};
vec2 gritStepY = holeStepY / ${toFloat(GRIT_SIZE)};
// Each hole uses another part of the picture.
vec2 gritSpot = holeSpot / ${toFloat(GRIT_SIZE)} + vHoleTile * 7.3;
vec4 grit = textureGrad(gritMap, gritSpot, gritStepX, gritStepY);
float stoneShare = smoothstep(-0.06, 0.06, hole.a - grit.b) * smoothstep(0.0, 0.25, grit.g)
  * (1.0 - 0.75 * holeFar);
vec3 stoneColour = mix(DARK_STONE, PALE_STONE, fract(grit.b * 7.0)) * (0.7 + 0.45 * grit.g);
float speckle = 0.6 + 0.8 * grit.a;
// The same picture again, smaller, for the fine gravel between the stones.
vec4 fine = textureGrad(gritMap, gritSpot.yx * 2.7, gritStepX.yx * 2.7, gritStepY.yx * 2.7);
float fineShare = smoothstep(-0.1, 0.1, hole.a * 1.2 - fine.b) * smoothstep(0.0, 0.3, fine.g)
  * (1.0 - 0.9 * holeFar);
vec3 fineColour = mix(DARK_STONE, PALE_STONE, fract(fine.b * 5.0)) * (0.6 + 0.6 * fine.g);

if (isInHole) {
  float dust = smoothstep(0.35, 0.65, grit.a * 0.6 + (1.0 - hole.a) * 0.55);
  vec3 ground = mix(CRUSHED_STONE, DUST, dust) * speckle;
  ground *= 0.7 + 0.6 * fine.a;
  ground = mix(ground, fineColour, fineShare * 0.85);
  ground = mix(ground, stoneColour, stoneShare);
  // The broken side of the tar shows its layers, and the stones that were rolled into it.
  float layer = holeDrop / vHoleSize.y;
  vec3 broken = mix(FRESH_BREAK, OLD_BREAK, smoothstep(0.5, 0.56, layer + (grit.a - 0.5) * 0.3));
  broken = mix(broken, stoneColour * 0.8, step(0.72, grit.b) * grit.g);
  float isWall = (1.0 - smoothstep(0.9, 1.1, layer))
    * (1.0 - smoothstep(0.035, 0.06, holeEdge));
  diffuseColor.rgb = mix(ground, broken, isWall);
  // Less of the sky reaches the foot of the sides.
  diffuseColor.rgb *= 1.0 - 0.55 * clamp(holeDrop / (max(holeEdge, 0.0) + 0.05) * 0.6, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 - 0.7 * holeFar * smoothstep(0.0, 0.05, holeDrop);
  #if NUM_DIR_LIGHTS > 0
    vec3 sun = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz;
    vec2 towardsSun = vec2(
      sun.x * vHoleFacing.x - sun.z * vHoleFacing.y,
      sun.x * vHoleFacing.y + sun.z * vHoleFacing.x) / max(sun.y, 0.08);
    float shade = 0.0;
    for (int i = 1; i <= ${SHADE_STEPS}; i++) {
      float up = holeDrop * float(i) / ${toFloat(SHADE_STEPS)};
      float ground = getHoleDepth(holeSpot + towardsSun * up, holeBlur);
      shade = max(shade, smoothstep(0.004, 0.016, holeDrop - up - ground));
    }
    diffuseColor.rgb *= 1.0 - 0.6 * shade;
  #endif
} else {
  float cracks = hole.b;
  // Bent lines of uneven width, which end here and there. Straight ones look like tiles.
  vec2 crackSpot = gritSpot * 0.85 + (vec2(grit.a, fine.a) - 0.5) * 0.045;
  float gap = textureGrad(gritMap, crackSpot, gritStepX, gritStepY).r;
  float width = mix(0.02, 0.17, cracks) * (0.4 + 1.2 * fine.a);
  float crack = (1.0 - smoothstep(width * 0.3, width, gap))
    * smoothstep(0.25, 0.6, cracks * 0.75 + (grit.a - 0.5) * 0.9 + 0.1);
  // From far away a pale ring of gravel sets the hole off from the tar, also in the shade.
  float dust = mix(0.5 * smoothstep(0.12, 0.7, hole.a + (grit.a - 0.5) * 0.5),
    0.72 * smoothstep(0.1, 0.65, hole.a + (grit.a - 0.5) * 0.7), holeFar);
  float stones = stoneShare * smoothstep(0.02, 0.08, hole.a);
  // The last bit of tar at the edge is dark, where pieces broke off lately.
  float rim = smoothstep(-0.035 - holePixel - 0.05 * holeFar, 0.0, holeEdge);
  diffuseColor.rgb = mix(mix(DUST, PALE_DUST, holeFar) * speckle, CRACK, max(crack, rim * 0.8));
  float gravel = fineShare * smoothstep(0.1, 0.5, hole.a);
  diffuseColor.rgb = mix(diffuseColor.rgb, fineColour, gravel * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, stoneColour, stones);
  diffuseColor.a = max(max(dust, crack * 0.8), max(max(stones, gravel * 0.8), rim));
  if (diffuseColor.a < 0.01) discard;
}
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
  const float REACH = 0.03;
  vec2 slope = vec2(0.0);
  if (isInHole) {
    float here = getHoleDepth(holeSpot, holeBlur);
    slope = vec2(
      getHoleDepth(holeSpot + vec2(REACH, 0.0), holeBlur) - here,
      getHoleDepth(holeSpot + vec2(0.0, REACH), holeBlur) - here) / REACH;
  }
  const float NEAR = 0.004;
  vec2 rise = vec2(
    textureGrad(gritMap, gritSpot + vec2(NEAR, 0.0), gritStepX, gritStepY).g,
    textureGrad(gritMap, gritSpot + vec2(0.0, NEAR), gritStepX, gritStepY).g) - grit.g;
  slope -= rise * 1.6 * stoneShare;
  normal = normalize(toHoleView(vec3(slope.x, 1.0, slope.y)));
}
`;

// Things in a hole are only hidden by the ground that is really in front of them.
const FRAGMENT_DEPTH = /* glsl */ `
#include <dithering_fragment>
float holeViewZ = -vViewPosition.z * (1.0 + holeDrop / max(-vHoleRay.y, 0.02));
gl_FragDepth = 0.5 - 0.5 * (projectionMatrix[2][2] * holeViewZ + projectionMatrix[3][2]) / holeViewZ;
`;

// Lets a flat piece of road look like a real hole, with the ground that potholeAtlas.js describes
// and the stones of gritTexture.js. It is drawn over the road, so its order matters.
export function createPotholeMaterial({ texture, perMetre }, gritTexture) {
  const material = new THREE.MeshStandardMaterial({
    roughness: 1,
    depthFunc: THREE.AlwaysDepth,
    // Blended, but still drawn together with the solid things and so before everything on the road.
    blending: THREE.CustomBlending
  });
  // It brings its own dirt.
  material.userData.staysClean = true;
  return changeShader(material, 'pothole', (shader) => {
    Object.assign(shader.uniforms, {
      holeMap: { value: texture },
      gritMap: { value: gritTexture },
      holePerMetre: { value: new THREE.Vector2(...perMetre) }
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace('#include <begin_vertex>', VERTEX_PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <color_fragment>', FRAGMENT_COLOUR)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
      .replace('#include <dithering_fragment>', FRAGMENT_DEPTH);
  });
}
