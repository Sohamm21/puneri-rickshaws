import * as THREE from 'three';
import { changeShader } from '../../shaderChanges.js';
import { getWallPictures, PICTURE_SIZE } from './wallPictures.js';

// What a wall is made of. Paint on a building shows cement where it was repaired, and paint on a
// compound wall shows the bricks where the plaster fell off.
export const WALL_KINDS = { none: 0, painted: 1, stone: 2, brick: 3, compound: 4 };

const VERTEX_SETUP = /* glsl */ `
#include <common>
attribute vec2 wallFace;
varying vec2 vWallFace;
`;

const FRAGMENT_SETUP = /* glsl */ `
#include <common>
varying vec2 vWallFace;
uniform sampler2D wallPictures;
uniform vec2 wallGrid;
float wallRelief = 0.0;
`;

// Metres that the rain has run down from the edge above it. On a painted facade that edge is the
// ledge over the windows or the sill below them, at the heights of facadeTextures.js.
const FRAGMENT_DROP = /* glsl */ `
float wallDrop = vWallFace.x - vWeatherPosition.y;
#ifdef WALL_FLOORS
{
  vec2 bay = fract(vMapUv * wallGrid);
  float underLedge = (0.816 - bay.y) * 3.1;
  float underSill = (0.2 - bay.y) * 3.1;
  wallDrop = underLedge > 0.0 ? underLedge : 9.0;
  if (underSill > 0.0 && abs(bay.x - 0.5) < 0.31) wallDrop = underSill;
}
#endif
`;

// Runs once the dirt and the scan are on. All pictures are read outside the branches, because their
// sharpness depends on the neighbouring pixels.
const FRAGMENT_COLOUR = /* glsl */ `
#include <metalnessmap_fragment>
${FRAGMENT_DROP}
{
  vec3 made = texture2D(wallPictures, weatherSpot / ${PICTURE_SIZE.toFixed(1)}).rgb;
  float crack = texture2D(wallPictures, weatherSpot / 5.3 + 0.21).b;
  float runs = texture2D(weatherNoise, weatherSpot * vec2(0.61, 0.045)).g;
  vec3 patches = texture2D(weatherNoise, weatherSpot * 0.113 + 0.37).rgb;
  float reach = texture2D(weatherNoise, weatherSpot * vec2(0.173, 0.01) + 0.6).g;

  float kind = floor(vWallFace.y + 0.5);
  float share = isFlat || kind < 0.5 ? 0.0 : 1.0;
  #ifdef USE_ROUGHNESSMAP
    // Glass, frames and shutters are smoother than the wall around them.
    share *= smoothstep(0.8, 0.9, texelRoughness.g);
  #endif
  bool isCompound = kind > 3.5;
  bool isStone = kind > 1.5 && kind < 2.5;
  bool isBrick = kind > 2.5 && !isCompound;
  float foot = max(vWeatherPosition.y, 0.0);
  vec3 mortar = vec3(0.3, 0.275, 0.235);
  vec3 worn = diffuseColor.rgb;
  float relief = 0.0;

  if (isStone) {
    worn *= mix(made.r * 2.1, 1.7, smoothstep(0.7, 0.86, made.r));
    relief = -smoothstep(0.62, 0.85, made.r);
  } else if (isBrick) {
    worn = mix(worn * made.g * 2.0, mortar, smoothstep(0.68, 0.86, made.g) * 0.8);
    relief = -smoothstep(0.62, 0.85, made.g) * 0.5;
  } else {
    float edge = isCompound ? 0.83 - 0.13 * exp(-foot * 1.6) : 0.96;
    float age = patches.g + weatherGrain * 0.09;
    float bare = smoothstep(edge, edge + 0.025, age);
    float rim = smoothstep(edge - 0.035, edge, age) * (1.0 - bare);
    float isCracked = smoothstep(0.5, 0.62, patches.r) * (1.0 - bare);
    vec3 below = vec3(0.31, 0.295, 0.265) * (0.9 + weatherGrain * 0.5);
    if (!isCompound) below = mix(worn * 0.8, below, 0.35);
    if (isCompound) {
      // The bricks only show in the middle of a hole, with rough plaster around them.
      vec3 bricks = mix(vec3(0.3, 0.115, 0.07) * made.g * 2.0, mortar, smoothstep(0.68, 0.86, made.g));
      float open = smoothstep(edge + 0.05, edge + 0.065, age);
      below = mix(below, bricks, open);
      relief = -bare * 0.6 - open * smoothstep(0.62, 0.85, made.g) * 0.4;
      // A plinth of bare cement along the ground.
      float plinth = 1.0 - smoothstep(0.235, 0.245, foot);
      worn = mix(worn, vec3(0.2, 0.185, 0.16) * (0.9 + weatherGrain * 0.6), plinth);
      worn *= 1.0 - 0.35 * (smoothstep(0.215, 0.235, foot) - smoothstep(0.245, 0.26, foot));
    }
    worn = mix(worn * (1.0 - 0.18 * rim), below, bare);
    worn *= 1.0 - 0.5 * crack * isCracked;
  }

  float runLength = 0.15 + 1.7 * reach * reach;
  float wet = smoothstep(0.5, 0.78, runs) * (1.0 - smoothstep(0.0, runLength, wallDrop)) * step(0.0, wallDrop);
  // A thin line of dirt right below the edge, where every drop hangs.
  wet = max(wet * 0.8, (1.0 - smoothstep(0.0, 0.1, abs(wallDrop))) * 0.4);
  worn = mix(worn, worn * vec3(0.42, 0.38, 0.32), wet);

  diffuseColor.rgb = mix(diffuseColor.rgb, worn, share);
  wallRelief = relief * share;
}
`;

// Joints and holes lie deeper than what is around them.
const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 wallX = dFdx(-vViewPosition);
  vec3 wallY = dFdy(-vViewPosition);
  vec3 wallAcrossX = cross(wallY, normal);
  vec3 wallAcrossY = cross(normal, wallX);
  float wallArea = dot(wallX, wallAcrossX) * faceDirection;
  vec2 wallSlope = vec2(dFdx(wallRelief), dFdy(wallRelief)) * 0.007;
  vec3 wallTilt = sign(wallArea) * (wallSlope.x * wallAcrossX + wallSlope.y * wallAcrossY);
  normal = normalize(abs(wallArea) * normal - wallTilt);
}
`;

// Says what a shape is made of, and that rain runs down it from `top`, or else from its highest
// point. Returns the shape.
export function markWall(geometry, kind, top = null) {
  if (top === null) {
    geometry.computeBoundingBox();
    top = geometry.boundingBox.max.y;
  }
  const { count } = geometry.attributes.position;
  const values = Array.from({ length: count }, () => [top, kind]).flat();
  return geometry.setAttribute('wallFace', new THREE.Float32BufferAttribute(values, 2));
}

// Makes a material look like old walls: dirt that ran down from ledges, cracks, repairs, stones and
// bricks. Its shapes need markWall, and it has to be weathered as well. `bays` and `floors` are
// what the picture of a painted facade shows. Returns the material.
export function wearWalls(material, { bays = 0, floors = 0 } = {}) {
  if (floors > 0) material.defines.WALL_FLOORS = '';
  return changeShader(material, 'wall wear', (shader) => {
    shader.uniforms.wallPictures = { value: getWallPictures() };
    shader.uniforms.wallGrid = { value: new THREE.Vector2(bays, floors) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_SETUP)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWallFace = wallFace;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_SETUP)
      .replace('#include <metalnessmap_fragment>', FRAGMENT_COLOUR)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
  });
}
