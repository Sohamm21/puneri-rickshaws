import { SHOP_LIGHT } from '../../shared/config.js';
import { LAMP_REACH } from './lampMap.js';

// How wide a streak is on each side, in metres, and how bright compared with the light that makes it.
const LAMP = { width: 1.5, strength: 0.024, colour: [1, 0.55, 0.24] };
const SHOP = { width: 2.4, strength: 0.018, colour: [1, 0.78, 0.52] };

const toFloat = (value) => value.toFixed(3);
const toVec3 = (colour) => `vec3(${colour.map(toFloat).join(', ')})`;

// Shader code for how much of a light at `toLight` is seen in worn tar, which stretches it towards
// the viewer. `away` points away from the viewer.
export const SHEEN_SETUP = /* glsl */ `
float getTarStreak(vec2 toLight, vec2 away, float width) {
  float across = (toLight.x * away.y - toLight.y * away.x) / width;
  return exp(-across * across) * smoothstep(-2.0, 1.5, dot(toLight, away));
}
`;

// Lets polished tar shine dully below street lamps and in front of lit shops. It needs `tarPolish`, from
// 0 to 1, and `weatherGrain`, and reads the map of the light from lampLight.js again, but only after dark.
export const SHEEN_LIGHT = /* glsl */ `
#include <lights_fragment_end>
#ifdef USE_FOG
if (max(lampLevel.x, lampLevel.y) > 0.0) {
  vec3 sheenView = (vec4(vHazeView, 0.0) * viewMatrix).xyz;
  float sheenGap = max(length(sheenView.xz), 0.01);
  vec2 sheenAway = sheenView.xz / sheenGap;
  vec2 sheenPlace = clamp(
    (sheenView.xz + cameraPosition.xz - lampArea.xy) * lampArea.zw, 0.001, 0.999) * vec2(1.0, 0.5);
  vec3 sheenLamp = texture2D(lampMaps[0], sheenPlace).xyz;
  vec3 sheenShop = texture2D(lampMaps[0], sheenPlace + vec2(0.0, 0.5)).xyz;
  // Tar only shines when it is seen from low down.
  float sheenLow = pow(sheenGap / length(sheenView), 6.0);
  float sheenShare = tarPolish * sheenLow * clamp(1.0 + weatherGrain * 1.2, 0.0, 2.0);
  reflectedLight.directSpecular += sheenShare * (
    ${toVec3(LAMP.colour)} * (${toFloat(LAMP.strength)} * lampLevel.x * sheenLamp.z
      * getTarStreak((sheenLamp.xy * 2.0 - 1.0) * ${toFloat(LAMP_REACH)}, sheenAway, ${toFloat(LAMP.width)}))
    + ${toVec3(SHOP.colour)} * (${toFloat(SHOP.strength)} * lampLevel.y * sheenShop.z
      * getTarStreak((sheenShop.xy * 2.0 - 1.0) * ${toFloat(SHOP_LIGHT.reach)}, sheenAway, ${toFloat(SHOP.width)})));
}
#endif
`;
