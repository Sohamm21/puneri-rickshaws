export const PASS_THROUGH = /* glsl */ `
varying vec2 vPlace;
void main() {
  vPlace = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// One look through the lens with the smoke and the sparks in front of it, as a share of the whole picture.
export const EXPOSE = /* glsl */ `
uniform sampler2D street;
uniform sampler2D effects;
uniform float share;
varying vec2 vPlace;
void main() {
  vec4 effect = texture2D(effects, vPlace);
  vec3 light = texture2D(street, vPlace).rgb * (1.0 - effect.a) + effect.rgb;
  // One wild pixel would leave a dot in the whole picture.
  gl_FragColor = vec4(clamp(light, 0.0, 60.0) * share, 1.0);
}
`;

// From light to the finished picture: the film curve of the game, then the colours, a darker edge and grain.
export const DEVELOP = /* glsl */ `
uniform sampler2D light;
uniform float exposure;
uniform float seed;
uniform sampler2D words;
uniform float hasWords;
uniform float vignette;
uniform float grain;
uniform float saturation;
uniform float shadowLift;
uniform vec3 tint;
varying vec2 vPlace;

vec3 fitCurve(vec3 value) {
  vec3 above = value * (value + 0.0245786) - 0.000090537;
  vec3 below = value * (0.983729 * value + 0.4329510) + 0.238081;
  return above / below;
}

// The same curve as ACESFilmicToneMapping of three.js.
vec3 toFilm(vec3 colour) {
  const mat3 INTO = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  return clamp(OUT * fitCurve(INTO * (colour * exposure / 0.6)), 0.0, 1.0);
}

// Without any pattern, which a simple sine would show in a plain sky.
float random(vec2 place) {
  vec3 mixed = fract(vec3(place.xyx) * 0.1031 + seed * 0.0371);
  mixed += dot(mixed, mixed.yzx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}

void main() {
  vec2 fromMiddle = (vPlace - 0.5) * vec2(0.8, 1.0);
  float edge = 1.0 - vignette * smoothstep(0.25, 0.72, length(fromMiddle));
  vec3 colour = toFilm(texture2D(light, vPlace).rgb * tint * edge);
  colour = mix(vec3(dot(colour, vec3(0.2126, 0.7152, 0.0722))), colour, saturation);
  colour = clamp(colour, 0.0, 1.0);
  colour = mix(colour * 12.92, 1.055 * pow(colour, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, colour));
  // Open shadows, without a grey veil over the lights.
  colour += shadowLift * (1.0 - colour) * (1.0 - colour) * smoothstep(0.0, 0.12, colour);
  float bright = dot(colour, vec3(0.333));
  float noise = random(gl_FragCoord.xy) + random(gl_FragCoord.xy + 411.7) - 1.0;
  colour += noise * grain * (1.0 - 0.7 * bright);
  if (hasWords > 0.5) {
    vec4 word = texture2D(words, vPlace);
    colour = colour * (1.0 - word.a) + word.rgb;
  }
  gl_FragColor = vec4(colour, 1.0);
}
`;
