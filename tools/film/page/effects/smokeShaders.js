// How many lamps can light the smoke at once.
export const MOST_LAMPS = 6;

// Whether something of the street is in front of a place in the smoke, and how close behind it the street begins.
export const DEPTH = /* glsl */ `
uniform sampler2D depth;
uniform vec2 pictureSize;
uniform vec2 range;
float getRoomBehind(float distanceAhead) {
  float stored = texture2D(depth, gl_FragCoord.xy / pictureSize).r;
  float ahead = range.x * range.y / (range.y - stored * (range.y - range.x));
  return ahead - distanceAhead;
}
`;

export const SMOKE_VERTEX = /* glsl */ `
#include <packing>
attribute vec4 place;
attribute vec4 look;
attribute vec4 tint;
uniform sampler2D shadowPicture;
uniform mat4 shadowMatrix;
uniform float hasShadow;
varying vec2 vSpot;
varying vec4 vLook;
varying vec4 vTint;
varying vec3 vWorld;
varying float vSun;
varying float vAhead;
varying vec2 vTurn;
void main() {
  vSpot = position.xy;
  vLook = look;
  vTint = tint;
  vTurn = vec2(cos(look.x), sin(look.x));
  vec2 turned = vec2(
    position.x * vTurn.x - position.y * vTurn.y,
    position.x * vTurn.y + position.y * vTurn.x
  );
  vec4 seen = viewMatrix * vec4(place.xyz, 1.0);
  seen.xy += turned * place.w;
  vAhead = -seen.z;
  vWorld = (inverse(viewMatrix) * seen).xyz;
  // The shade of trees and houses falls on the smoke too. Seen from the middle, so that a puff is lit as one.
  vec3 toMiddle = mix(vWorld, place.xyz, 0.35);
  vec4 spot = shadowMatrix * vec4(toMiddle, 1.0);
  spot.xyz /= spot.w;
  bool isInside = all(greaterThan(spot.xyz, vec3(0.0))) && all(lessThan(spot.xyz, vec3(1.0)));
  float lit = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 aside = vec2(float(i / 2) - 0.5, float(i % 2) - 0.5) * 0.004;
    float stored = unpackRGBAToDepth(textureLod(shadowPicture, spot.xy + aside, 0.0));
    lit += step(spot.z - 0.002, stored) * 0.25;
  }
  vSun = isInside && hasShadow > 0.5 ? lit : 1.0;
  gl_Position = projectionMatrix * seen;
}
`;

export const SMOKE_FRAGMENT = /* glsl */ `
#define MOST_LAMPS ${MOST_LAMPS}
${DEPTH}
uniform sampler2D puffs;
uniform vec3 sunColour;
uniform vec3 sunFrom;
uniform vec3 above;
uniform vec3 below;
uniform vec4 lampPlaces[MOST_LAMPS];
uniform vec4 lampWays[MOST_LAMPS];
uniform vec3 lampColours[MOST_LAMPS];
varying vec2 vSpot;
varying vec4 vLook;
varying vec4 vTint;
varying vec3 vWorld;
varying float vSun;
varying float vAhead;
varying vec2 vTurn;
void main() {
  float room = getRoomBehind(vAhead);
  if (room <= 0.0) discard;
  float number = vLook.z;
  vec2 corner = vec2(mod(number, 2.0), floor(number / 2.0));
  vec4 puff = texture2D(puffs, (corner + vSpot * 0.5 + 0.5) * 0.5);
  // Old smoke comes apart at its thin places first.
  float thick = smoothstep(vLook.w, min(1.0, vLook.w + 0.65), puff.a);
  // Never thicker at the edge of its square, or many puffs in one place would show corners.
  thick *= smoothstep(1.0, 0.45, length(vSpot));
  float alpha = thick * vLook.y * smoothstep(0.0, vTint.a, room) * smoothstep(0.15, 0.9, vAhead);
  if (alpha < 0.002) discard;

  vec2 slope = puff.rg * 2.0 - 1.0;
  slope = vec2(slope.x * vTurn.x - slope.y * vTurn.y, slope.x * vTurn.y + slope.y * vTurn.x);
  vec3 facing = normalize(vec3(slope + vSpot * 0.25, 0.75));
  facing = normalize((vec4(facing, 0.0) * viewMatrix).xyz);
  vec3 away = normalize(vWorld - cameraPosition);

  vec3 light = mix(below, above, facing.y * 0.5 + 0.5);
  float wrapped = max(0.0, dot(facing, sunFrom) * 0.6 + 0.4);
  // Thin smoke in front of the sun glows, and thick smoke keeps the light.
  float through = pow(max(0.0, dot(away, sunFrom)), 6.0) * (1.0 - 0.75 * thick) * 1.6;
  light += sunColour * vSun * (wrapped * 0.32 + through);
  for (int i = 0; i < MOST_LAMPS; i++) {
    vec3 toLamp = lampPlaces[i].xyz - vWorld;
    float metres = length(toLamp);
    toLamp /= max(metres, 0.01);
    float cone = smoothstep(lampWays[i].w, mix(lampWays[i].w, 1.0, 0.5), dot(-toLamp, lampWays[i].xyz));
    float fade = 1.0 - smoothstep(0.5, 1.0, metres / lampPlaces[i].w);
    float glow = 0.35 + 0.65 * max(0.0, dot(facing, toLamp)) + 1.2 * pow(max(0.0, dot(away, toLamp)), 4.0);
    light += lampColours[i] * cone * fade * glow / (0.4 + metres * metres);
  }
  gl_FragColor = vec4(vTint.rgb * light * alpha, alpha);
}
`;

export const SPARK_VERTEX = /* glsl */ `
attribute vec3 start;
attribute vec3 end;
attribute vec3 shine;
uniform float pixel;
varying vec3 vShine;
varying float vAcross;
varying float vAhead;
void main() {
  vec4 from = viewMatrix * vec4(start, 1.0);
  vec4 to = viewMatrix * vec4(end, 1.0);
  vec4 seen = mix(from, to, position.y);
  vec2 way = to.xy / -to.z - from.xy / -from.z;
  way = length(way) > 0.00001 ? normalize(way) : vec2(0.0, 1.0);
  // Never thinner than a pixel, or it would flicker.
  float width = max(0.0013, pixel * -seen.z);
  seen.xy += vec2(-way.y, way.x) * position.x * width + way * (position.y * 2.0 - 1.0) * width;
  vAcross = position.x;
  vAhead = -seen.z;
  vShine = shine;
  gl_Position = projectionMatrix * seen;
}
`;

export const SPARK_FRAGMENT = /* glsl */ `
${DEPTH}
varying vec3 vShine;
varying float vAcross;
varying float vAhead;
void main() {
  if (getRoomBehind(vAhead) < -0.02) discard;
  gl_FragColor = vec4(vShine * (1.0 - vAcross * vAcross), 0.0);
}
`;
