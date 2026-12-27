// Shader code that fades something out by leaving out more and more of its pixels, which needs no
// sorting, unlike transparency. `visibility` names a number from 0 to 1.
export function fadeBy(visibility) {
  return /* glsl */ `
if (${visibility} < 1.0) {
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (grain >= ${visibility}) discard;
}
`;
}
