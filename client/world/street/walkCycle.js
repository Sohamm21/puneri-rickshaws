import * as THREE from 'three';

// What a vertex is made of, stored in `surface.x`.
export const SURFACES = { plain: 0, clothes: 1, skin: 2, phone: 3 };

// Walking happens in the vertex shader, so a crowd costs the processor almost nothing.
//
// Each vertex has:
//   limb       how much it swings (negative for the opposite leg or arm), the height it swings
//              from, the height it bends at, and how far (negative bends back, like a knee)
//   surface.x  one of SURFACES
//   surface.y  how far the legs push loose cloth out: negative in front, positive behind
// Each person has:
//   loose      after an accident: how limp they are, their final pose (below 0.5 is on the back),
//              how much their limbs are thrown about, and how visible they are
//   gait       where they are in their stride, how briskly they walk, and 1 if on the phone
const MOVEMENT = /* glsl */ `
attribute vec4 limb;
attribute vec2 surface;
attribute vec3 gait;
attribute vec4 loose;
varying float vVisibility;

vec3 swingAround(vec3 point, float height, float angle) {
  float y = point.y - height;
  float s = sin(angle);
  float c = cos(angle);
  return vec3(point.x, height + y * c - point.z * s, y * s + point.z * c);
}

vec2 turnFlat(vec2 point, vec2 pivot, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  point -= pivot;
  return pivot + vec2(point.x * c - point.y * s, point.x * s + point.y * c);
}

float pick(float number) {
  return fract(sin((loose.y + number) * 91.7) * 437.5);
}

// How far a limp arm or leg is flung out to its side: at the shoulder or hip, then at the
// elbow or knee. One leg stays nearly straight and the other is bent.
vec2 getSprawl() {
  float side = position.x < 0.0 ? -1.0 : 1.0;
  float ownNumber = side * 0.31;
  vec2 sprawl;
  if (limb.w > 0.0) {
    sprawl = vec2(mix(0.5, 2.3, pick(ownNumber)), mix(-0.9, 0.7, pick(ownNumber + 2.0)));
    sprawl.x += loose.z * 0.9;
  } else {
    bool isBent = (pick(5.0) < 0.5) == (side < 0.0);
    sprawl = isBent ? vec2(0.5, -1.0) : vec2(0.12, -0.12);
    sprawl += loose.z * vec2(0.25, -0.4) * side;
  }
  return sprawl * side * loose.x;
}

// Everything bends sideways, because by then the body is lying flat on the road.
vec3 goLimp(vec3 point) {
  vec2 sprawl = getSprawl();
  bool isArm = limb.w > 0.0;
  bool isLeg = !isArm && abs(limb.x) > 0.0;
  float side = position.x < 0.0 ? -1.0 : 1.0;
  float towardsRoad = loose.y < 0.5 ? 1.0 : -1.0;
  if (isArm || isLeg) {
    float isBelowJoint = 1.0 - smoothstep(limb.z - 0.05, limb.z + 0.05, position.y);
    vec2 root = isArm ? vec2(side * 0.18, limb.y - 0.02) : vec2(side * 0.08, limb.y);
    if (abs(limb.w) > 0.0) {
      point.xy = turnFlat(point.xy, vec2(side * (isArm ? 0.228 : 0.087), limb.z),
        sprawl.y * isBelowJoint);
    }
    point.xy = turnFlat(point.xy, root, sprawl.x);
    float reach = clamp((limb.y - position.y) * 2.5, 0.0, 1.0);
    point.z += towardsRoad * (isArm ? 0.1 : 0.07) * reach * loose.x;
  } else if (surface.y != 0.0) {
    // Loose cloth spreads out with the legs under it.
    float drop = max(0.0, limb.y - position.y);
    point.x += tan(sprawl.x) * drop * min(1.0, abs(position.x) / 0.12);
  }
  if (!isArm) {
    // The head rolls to one side.
    float isHead = smoothstep(1.45, 1.54, position.y);
    float roll = (pick(8.0) < 0.5 ? -1.0 : 1.0) * loose.x * isHead;
    point.xz = turnFlat(point.xz, vec2(0.0, 0.01), roll * 0.95);
    point.xy = turnFlat(point.xy, vec2(0.0, 1.47), roll * 0.22);
    point.z += towardsRoad * 0.05 * isHead * loose.x;
  }
  float curl = (pick(11.0) - 0.5) * 0.7 * loose.x;
  float isUpperBody = isArm ? 1.0 : smoothstep(0.9, 1.3, position.y);
  point.xy = turnFlat(point.xy, vec2(0.0, 1.0), curl * isUpperBody);
  return point;
}

vec3 walk(vec3 point) {
  vVisibility = loose.w;
  float isPhone = step(2.5, surface.x);
  bool isArm = limb.w > 0.0;
  float isHoldingPhone = isArm && limb.x < 0.0 ? gait.z : 0.0;
  // Without a call to make, the phone is tucked away inside the body.
  if (isPhone * (1.0 - gait.z) > 0.5) return vec3(0.0, 1.2, 0.0);

  float stride = gait.x + (limb.x < 0.0 ? 3.14159265 : 0.0);
  float bend = (isArm ? 0.6 + 0.4 * sin(stride) : max(0.0, cos(stride))) * limb.w * gait.y;
  bend = mix(bend, 1.75, isHoldingPhone);
  float swing = sin(stride) * abs(limb.x) * gait.y;
  swing = mix(swing, 0.35, isHoldingPhone);

  float isBelowJoint = 1.0 - smoothstep(limb.z - 0.05, limb.z + 0.05, point.y);
  point = swingAround(point, limb.z, bend * isBelowJoint);
  point = swingAround(point, limb.y, swing);

  // Both legs reach equally far, one forward and one back, so the cloth always covers them.
  float reach = sin(abs(sin(gait.x) * surface.y) * gait.y);
  point.z += sign(surface.y) * max(0.0, limb.y - point.y) * reach;

  // Shoulders turn against the hips, and the head bows towards a phone.
  float twist = sin(gait.x) * 0.09 * gait.y * smoothstep(0.95, 1.35, position.y);
  twist *= 1.0 - smoothstep(1.45, 1.55, position.y) * (isArm ? 0.0 : 1.0);
  point.xz += vec2(-point.z, point.x) * twist;
  float isHead = isArm ? 0.0 : smoothstep(1.46, 1.54, position.y);
  point = swingAround(point, 1.48, -0.4 * gait.z * isHead);

  point.y += (cos(gait.x * 2.0) - 1.0) * 0.012 * gait.y;
  if (loose.x > 0.0) point = goLimp(point);
  return point;
}
`;

const LOOK_VERTEX = /* glsl */ `
attribute vec3 clothes;
attribute vec2 look;
varying vec4 vCloth;
varying float vPattern;
`;

const COLOUR_VERTEX = /* glsl */ `
#include <color_vertex>
bool isClothes = surface.x > 0.5 && surface.x < 1.5;
if (isClothes) vColor.rgb = clothes;
if (surface.x > 1.5 && surface.x < 2.5) vColor.rgb *= mix(0.62, 1.5, look.y);
// Sleeves wrap round the arm, everything else round the body.
bool isSleeve = limb.w > 0.0;
float middle = isSleeve ? sign(position.x) * 0.222 : 0.0;
vCloth = vec4(position.x - middle, position.yz, isClothes ? (isSleeve ? 2.0 : 1.0) : 0.0);
vPattern = look.x;
`;

// Checks or stripes on some clothes, and soft creases on all of them. Patterns fade out once
// they get finer than a pixel, because they would flicker.
const COLOUR_FRAGMENT = /* glsl */ `
#include <color_fragment>
if (vCloth.w > 0.5) {
  float around = atan(vCloth.z, vCloth.x) * (vCloth.w > 1.5 ? 6.0 : 18.0);
  vec2 weave = vec2(around, vCloth.y * 125.0);
  float fade = 1.0 - smoothstep(0.6, 2.2, max(fwidth(weave.x), fwidth(weave.y)));
  float isStriped = step(0.55, vPattern);
  float isChecked = step(0.75, vPattern);
  float lines = smoothstep(0.55, 0.9, sin(weave.x)) * isStriped;
  lines = max(lines, smoothstep(0.55, 0.9, sin(weave.y)) * isChecked);
  diffuseColor.rgb *= 1.0 - 0.3 * lines * fade;
  float crease = sin(vCloth.y * 34.0 + sin(vCloth.x * 21.0) * 2.4 + vCloth.z * 9.0);
  diffuseColor.rgb *= 1.0 + 0.07 * crease;
}
`;

// Light has to follow the limbs round, or a flung-out arm is lit from the wrong side.
const TURN_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
if (loose.x > 0.0 && (limb.w != 0.0 || limb.x != 0.0)) {
  vec2 sprawl = getSprawl();
  float isBelowJoint = 1.0 - smoothstep(limb.z - 0.05, limb.z + 0.05, position.y);
  objectNormal.xy = turnFlat(objectNormal.xy, vec2(0.0), sprawl.x + sprawl.y * isBelowJoint);
}
`;

// Fades by leaving out more and more pixels, which needs no sorting, unlike transparency.
const FADE = /* glsl */ `
if (vVisibility < 1.0) {
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (grain >= vVisibility) discard;
}
`;

const MOVE = '#include <begin_vertex>\ntransformed = walk(transformed);';

export function createWalkingMaterial() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVEMENT}${LOOK_VERTEX}`)
      .replace('#include <beginnormal_vertex>', TURN_NORMAL)
      .replace('#include <begin_vertex>', MOVE)
      .replace('#include <color_vertex>', COLOUR_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vCloth;\nvarying float vPattern;\nvarying float vVisibility;'
      )
      .replace('#include <color_fragment>', COLOUR_FRAGMENT + FADE);
  };
  return material;
}

// Shadows are drawn separately, so they need the same movement.
export function createWalkingShadowMaterial() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVEMENT}`)
      .replace('#include <begin_vertex>', MOVE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vVisibility;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FADE}`);
  };
  return material;
}

// `getMovement(x, y, z)` returns { limb: [swing, from, joint, bend], push } for a vertex.
export function setMovement(geometry, getMovement, surface) {
  const { position } = geometry.attributes;
  const limbs = new Float32Array(position.count * 4);
  const surfaces = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const { limb, push } = getMovement(
      position.getX(i),
      position.getY(i),
      position.getZ(i)
    );
    limbs.set(limb, i * 4);
    surfaces.set([surface, push], i * 2);
  }
  geometry.setAttribute('limb', new THREE.BufferAttribute(limbs, 4));
  geometry.setAttribute('surface', new THREE.BufferAttribute(surfaces, 2));
  return geometry;
}
