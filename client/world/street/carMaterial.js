import { changeShader } from '../../shaderChanges.js';

const DECLARE_VERTEX = /* glsl */ `
#include <common>
// Place in the picture of the car. Parts that are not in it, such as the wheels, have 0.
attribute vec2 carUv;
varying vec2 vCarUv;
`;
const DECLARE_FRAGMENT = /* glsl */ `
#include <common>
uniform sampler2D carColours;
uniform sampler2D carDetails;
varying vec2 vCarUv;

// Tilts a normal by how the picture slopes across and up.
vec3 tiltByPicture(vec3 normal, vec3 toEye, vec2 slope, float isPictured) {
  vec3 alongX = dFdx(-toEye);
  vec3 alongY = dFdy(-toEye);
  vec2 uvX = dFdx(vCarUv);
  vec2 uvY = dFdy(vCarUv);
  vec3 perpX = cross(normal, alongX);
  vec3 perpY = cross(alongY, normal);
  vec3 across = perpY * uvX.x + perpX * uvY.x;
  vec3 up = perpY * uvX.y + perpX * uvY.y;
  across *= inversesqrt(max(dot(across, across), 1e-20));
  up *= inversesqrt(max(dot(up, up), 1e-20));
  vec3 tilted = normal * sqrt(max(0.05, 1.0 - dot(slope, slope))) +
    across * slope.x + up * slope.y;
  return normalize(mix(normal, tilted, isPictured));
}
`;
const COLOUR = /* glsl */ `
#include <color_fragment>
float isPictured = step(1e-6, vCarUv.x);
vec4 carColour = texture2D(carColours, vCarUv);
vec4 carDetail = texture2D(carDetails, vCarUv);
// How much of the car's own paint there is.
float paintShare = mix(1.0, carColour.a, isPictured);
diffuseColor.rgb = mix(diffuseColor.rgb, carColour.rgb + diffuseColor.rgb * carColour.a, isPictured);
`;
const ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = mix(carDetail.b, roughnessFactor, paintShare);
`;
const METALNESS = /* glsl */ `
#include <metalnessmap_fragment>
metalnessFactor = mix(carDetail.a, metalnessFactor, paintShare);
lacquer *= paintShare;
`;
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
normal = tiltByPicture(normal, vViewPosition, carDetail.rg * 2.0 - 1.0, isPictured);
`;
// Only the red glass of a tail lamp and the bright parts of a head lamp shine.
const GLOW = /* glsl */ `
#include <emissivemap_fragment>
bool isRed = diffuseColor.r > diffuseColor.b * 4.0;
float shining = isRed ? max(0.0, diffuseColor.r - 4.0 * diffuseColor.g) : diffuseColor.b;
bool isTail = vFinish.z < 2.8;
totalEmissiveRadiance *= mix(1.0, isTail == isRed ? shining : 0.0, isPictured);
`;

// Lets a material of finishes.js show the picture of a car, from carPicture.js, wherever its mesh has a place in it.
export function useCarPicture(material, { colours, details }) {
  return changeShader(material, 'car picture', (shader) => {
    shader.uniforms.carColours = { value: colours };
    shader.uniforms.carDetails = { value: details };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', DECLARE_VERTEX)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarUv = carUv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', DECLARE_FRAGMENT)
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', ROUGHNESS)
      .replace('#include <metalnessmap_fragment>', METALNESS)
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', GLOW);
  });
}
