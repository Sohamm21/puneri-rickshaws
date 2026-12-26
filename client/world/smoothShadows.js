import * as THREE from 'three';

const ORIGINAL = 'float getShadow(';

// Leaves cast tiny, hard-edged spots of light that flash while driving past. This averages a
// block of shadow pixels, blending at its edges so no grid shows. Far away the block spreads
// over all the ground that one screen pixel covers.
const SMOOTH_SHADOW = /* glsl */ `
#define BLOCK_WIDTH 3.0

float getShadow(sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity,
    float shadowBias, float shadowRadius, vec4 shadowCoord) {
  vec3 spot = shadowCoord.xyz / shadowCoord.w;
  vec2 acrossX = dFdx(spot.xy);
  vec2 acrossY = dFdy(spot.xy);
  spot.z += shadowBias;
  // Shadows fade in near the edge of the shadowed area instead of popping up along a line.
  vec2 toEdge = 1.0 - smoothstep(0.38, 0.49, abs(spot.xy - 0.5));
  float strength = toEdge.x * toEdge.y * step(spot.z, 1.0);
  if (strength <= 0.0) return 1.0;

  vec2 grid = spot.xy * shadowMapSize - 0.5;
  vec2 corner = floor(grid);
  vec2 blend = grid - corner;
  vec2 stretchX = acrossX * shadowMapSize;
  vec2 stretchY = acrossY * shadowMapSize;
  stretchX *= max(0.0, 1.0 - BLOCK_WIDTH / max(length(stretchX), 0.001));
  stretchY *= max(0.0, 1.0 - BLOCK_WIDTH / max(length(stretchY), 0.001));

  float light = 0.0;
  for (int row = 0; row < 4; row++) {
    for (int column = 0; column < 4; column++) {
      vec2 cell = vec2(float(column), float(row));
      vec2 share = cell / 3.0 - 0.5;
      vec2 spread = stretchX * share.x + stretchY * share.y;
      float weight = (column == 0 ? 1.0 - blend.x : column == 3 ? blend.x : 1.0)
        * (row == 0 ? 1.0 - blend.y : row == 3 ? blend.y : 1.0);
      vec2 place = (corner + cell - 0.5 + spread) / shadowMapSize;
      light += weight * texture2DCompare(shadowMap, place, spot.z);
    }
  }
  return mix(1.0, light / (BLOCK_WIDTH * BLOCK_WIDTH), strength * shadowIntensity);
}
`;

// Changes three.js's own shadow code, so call it once before anything is drawn.
export function enableSmoothShadows() {
  const code = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (code.includes('getOriginalShadow')) return;
  if (!code.includes(ORIGINAL)) throw new Error('three.js shadow code has changed');
  const end = code.lastIndexOf('#endif');
  THREE.ShaderChunk.shadowmap_pars_fragment =
    code.slice(0, end).replace(ORIGINAL, 'float getOriginalShadow(') +
    SMOOTH_SHADOW +
    code.slice(end);
}
