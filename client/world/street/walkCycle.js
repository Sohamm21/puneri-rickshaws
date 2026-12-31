import * as THREE from 'three';
import { fadeBy } from '../../pixelFade.js';
import { changeShader } from '../../shaderChanges.js';
import { dressMaterial, SURFACES } from './clothShader.js';

// What somebody can have in their hands.
export const HOLDS = { nothing: 0, phone: 1, chai: 2, goods: 3 };

// Walking happens in the vertex shader, so a crowd costs the processor almost nothing.
//
// Each vertex has:
//   limb       how much it swings (negative for the opposite leg or arm), the height it swings
//              from, the height it bends at, and how far (negative bends back, like a knee)
//   surface.x  one of SURFACES of clothShader.js
//   surface.y  how far the legs push loose cloth out: negative in front, positive behind
// Each person has (the third number of `gait` is one of HOLDS):
//   loose      after an accident: how limp they are, their final pose (below 0.5 is on the back),
//              how much their limbs are thrown about, and how visible they are
//   gait       where they are in their stride, how far their legs reach, 1 if on the phone, and
//              how much they are running
//   extras     how far an arm is stretched out to stop the traffic: up to 1 for the right arm,
//              down to -1 for the left one. Then 1 for somebody without bag, stole or cap, and
//              the number of the colour of their bag, where 0 leaves it as it is
//   pose       for somebody who stays in one place: how many metres lower than standing they sit,
//              how far the right and the left hand are lifted (1 to the belly, 2 to the face, 3 over
//              the ears), and
//              how far the head is turned
// `legSwing` and `kneeBend` are how far this kind of person can move their legs.
const MOVEMENT = /* glsl */ `
// How much a foot tilts with its shin. The ankle takes up the rest.
#define FOOT_FOLLOWS 0.4
// How far the thighs of somebody on a seat are bent up.
#define RIDER_HIP 1.25
// A hand that stops traffic: how far the upper arm is lifted sideways, how far elbow and wrist
// bend up from there, how far the arm points forward, and how far the head turns that way.
#define SHOW_SHOULDER 1.2
#define SHOW_ELBOW 0.3
#define SHOW_WRIST 1.2
#define SHOW_FORWARD 0.4
#define SHOW_HEAD 0.7
uniform float legSwing;
uniform float kneeBend;
attribute vec4 limb;
attribute vec2 surface;
attribute vec4 gait;
attribute vec4 loose;
attribute vec3 extras;
attribute vec4 pose;
#define hand extras.x
// Metres from the hip to the knee.
#define THIGH 0.42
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

// 1 for somebody on the phone, and 0 for whoever holds something else.
float isCalling() {
  return 1.0 - step(0.5, abs(gait.z - 1.0));
}

// How far the thighs of somebody who sits are bent up, so that both feet are flat on the ground.
float getSitting() {
  return acos(clamp(1.0 - pose.x / THIGH, 0.0, 1.0));
}

// Whether this is part of a bag, stole or cap that this person goes without.
bool isLeftOut() {
  if (extras.y < 0.5) return false;
  if (abs(surface.x - BAG) < 0.5) return true;
  bool isStill = limb.x == 0.0 && limb.w == 0.0;
  bool isSecond = abs(surface.x - SECOND) < 0.5;
  bool isCap = abs(surface.x - CLOTH_PART) < 0.5 && position.y > 1.6;
  return isStill && (isSecond || isCap);
}

// Makes a glass of chai or a folded piece of cloth out of the phone.
vec3 shapeHeldThing(vec3 point) {
  vec3 middle = vec3(0.21, 0.76, -0.07);
  if (gait.z > 2.5) return middle + vec3(-0.17, -0.06, 0.0) + (point - middle) * vec3(5.0, 2.6, 1.4);
  if (gait.z > 1.5) return middle + (point - middle) * vec3(0.9, 0.55, 7.0);
  return point;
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
      point.xy = turnFlat(point.xy, vec2(side * (isArm ? 0.21 : 0.09), limb.z),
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

// How far a leg is swung forward, as a share of its full swing. Runners lift their thighs higher
// in front than behind.
float getHip(float stride) {
  return mix(sin(stride) * gait.y, 0.3 + 1.25 * sin(stride), gait.w);
}

// How far a knee is bent, as a share of its bend. It folds while the leg comes forward, and a
// runner's heel comes up behind.
float getKnee(float stride) {
  float walking = (0.08 + max(0.0, cos(stride + 0.45))) * gait.y;
  return mix(walking, 0.4 + 1.3 * max(0.0, cos(stride + 0.35)), gait.w);
}

// How high the sole of one foot is above the road when the hips stay level.
float getSoleHeight(float stride) {
  float hip = getHip(stride) * legSwing;
  float shin = hip + getKnee(stride) * kneeBend;
  float foot = shin * FOOT_FOLLOWS;
  float toes = 0.15 * sin(foot);
  float heel = -0.07 * sin(foot);
  return 0.92 - 0.42 * cos(hip) - 0.41 * cos(shin) - 0.09 * cos(foot) + min(toes, heel);
}

// How far this arm is stretched out towards the traffic, from 0 to 1.
float getShown() {
  if (limb.w <= 0.0) return 0.0;
  return smoothstep(0.0, 1.0, limb.x < 0.0 ? hand : -hand);
}

// Turns of the shoulder or hip, the elbow or knee, and the ankle.
vec3 getJoints() {
  bool isArm = limb.w > 0.0;
  if (!isArm && limb.x == 0.0) return vec3(0.0);
  float stride = gait.x + (limb.x < 0.0 ? 3.14159265 : 0.0);
  vec3 joints;
  if (isArm) {
    // Runners keep their elbows bent.
    float walking = sin(stride) * gait.y;
    joints.x = abs(limb.x) * mix(walking, 1.3 * sin(stride) - 0.35, gait.w);
    float bend = (0.6 + 0.4 * sin(stride)) * gait.y + 0.25 * (1.0 - gait.y);
    joints.y = limb.w * mix(bend, 3.0 + 0.5 * sin(stride), gait.w);
    float isHoldingPhone = limb.x < 0.0 ? isCalling() * (1.0 - gait.w) : 0.0;
    joints.xy = mix(joints.xy, vec2(0.35, 1.75), isHoldingPhone);
    float lifted = limb.x < 0.0 ? pose.y : pose.z;
    vec2 held = mix(vec2(0.15, 1.35), vec2(0.8, 1.95), clamp(lifted - 1.0, 0.0, 1.0));
    held = mix(held, vec2(1.35, 2.55), clamp(lifted - 2.0, 0.0, 1.0));
    joints.xy = mix(joints.xy, held, min(lifted, 1.0));
    joints.xy *= 1.0 - getShown();
  } else if (pose.x > 0.0) {
    joints = vec3(getSitting(), -getSitting(), 0.0);
  } else {
    joints.x = getHip(stride) * abs(limb.x);
    joints.y = getKnee(stride) * limb.w;
    joints.z = (joints.x + joints.y) * (FOOT_FOLLOWS - 1.0);
  }
  #ifdef IS_RIDER
  // Still bent as on the seat when they come off, until they go limp.
  joints.xy += (isArm ? vec2(0.75, 0.45) : vec2(RIDER_HIP, -1.45)) * (1.0 - loose.x);
  #endif
  return joints;
}

float getShareBelow(float height) {
  return 1.0 - smoothstep(height - 0.05, height + 0.05, position.y);
}

// Stretches an arm out sideways with the palm towards the traffic, or turns the head that way.
// isPlace is 1 for a point and 0 for a normal, which only turns.
vec3 showHand(vec3 point, float isPlace) {
  if (hand == 0.0) return point;
  if (limb.w > 0.0) {
    float shown = getShown();
    float side = limb.x < 0.0 ? 1.0 : -1.0;
    float isHand = 1.0 - smoothstep(0.8, 0.865, position.y);
    vec2 shoulder = vec2(side * 0.17, limb.y - 0.01) * isPlace;
    float turn = shown * side;
    point.xy = turnFlat(point.xy, vec2(side * 0.22, 0.835) * isPlace,
      SHOW_WRIST * turn * isHand);
    point.xy = turnFlat(point.xy, vec2(side * 0.21, limb.z) * isPlace,
      SHOW_ELBOW * turn * getShareBelow(limb.z));
    point.xy = turnFlat(point.xy, shoulder, SHOW_SHOULDER * turn);
    point.xz = turnFlat(point.xz, vec2(shoulder.x, 0.0), -SHOW_FORWARD * turn);
  } else if (limb.x == 0.0) {
    float turn = sign(hand) * smoothstep(0.0, 1.0, abs(hand));
    float isHead = smoothstep(1.45, 1.54, position.y);
    point.xz = turnFlat(point.xz, vec2(0.0, 0.01) * isPlace, SHOW_HEAD * turn * isHead);
  }
  return point;
}

vec3 walk(vec3 point) {
  vVisibility = loose.w;
  float isPhone = abs(surface.x - PHONE) < 0.5 ? 1.0 : 0.0;
  bool isArm = limb.w > 0.0;
  // Without a call to make, the phone is tucked away inside the body.
  if (isPhone * (1.0 - gait.z) > 0.5 || isLeftOut()) return vec3(0.0, 1.2, 0.0);
  // Whatever somebody holds is gone while their hands are over their ears.
  if (isPhone > 0.5 && pose.y > 2.0) return vec3(0.0, 1.2, 0.0);
  if (isPhone > 0.5) point = shapeHeldThing(point);

  vec3 joints = getJoints();
  if (!isArm) point = swingAround(point, 0.09, joints.z * (1.0 - step(0.13, position.y)));
  point = swingAround(point, limb.z, joints.y * getShareBelow(limb.z));
  point = swingAround(point, limb.y, joints.x);
  point = showHand(point, 1.0);
  if (isArm) {
    // Hands that hold something come together in front of the body.
    float side = position.x < 0.0 ? -1.0 : 1.0;
    float lift = limb.x < 0.0 ? pose.y : pose.z;
    float onEars = clamp(lift - 2.0, 0.0, 1.0);
    float lifted = min(1.0, lift) * (1.0 - onEars);
    point.xz = turnFlat(point.xz, vec2(side * 0.2, 0.0), -0.35 * side * lifted);
    // Hands over the ears are close to the head.
    point.xz += vec2(-0.08 * side, 0.11) * onEars * smoothstep(1.3, 1.5, point.y);
  } else if (limb.x == 0.0) {
    float isFace = smoothstep(1.45, 1.54, position.y);
    point.xz = turnFlat(point.xz, vec2(0.0, 0.01), pose.w * isFace);
  }

  // The cloth reaches as far as the leg that is furthest forward, or furthest back.
  if (surface.y != 0.0) {
    float hip = getHip(gait.x);
    float otherHip = getHip(gait.x + 3.14159265);
    float furthest = surface.y < 0.0 ? max(hip, otherHip) : -min(hip, otherHip);
    float reach = tan(max(0.0, furthest) * abs(surface.y));
    point.z += sign(surface.y) * max(0.0, limb.y - point.y) * reach;
    if (pose.x > 0.0) {
      // In front it lies on the thighs, and behind it bunches up on the seat.
      float isFront = smoothstep(0.0, 0.2, -surface.y) * (1.0 - smoothstep(0.9, 0.98, position.y));
      float seated = getSitting() / 1.57;
      point.y += max(0.0, limb.y - point.y) * 0.75 * seated * (1.0 - isFront);
      point = swingAround(point, limb.y, getSitting() * isFront);
    }
    #ifdef IS_RIDER
    // Cloth over the lap comes along with the bent thighs.
    float onLap = smoothstep(0.0, 0.2, -surface.y) * (1.0 - smoothstep(0.9, 0.98, position.y));
    point = swingAround(point, limb.y, RIDER_HIP * (1.0 - loose.x) * onLap);
    #endif
  }

  // Shoulders turn against the hips, and the head bows towards a phone.
  float twist = sin(gait.x) * mix(0.09 * gait.y, 0.2, gait.w);
  twist *= smoothstep(0.95, 1.35, position.y);
  twist *= 1.0 - smoothstep(1.45, 1.55, position.y) * (isArm ? 0.0 : 1.0);
  point.xz += vec2(-point.z, point.x) * twist;
  float isHead = isArm ? 0.0 : smoothstep(1.46, 1.54, position.y);
  point = swingAround(point, 1.48, (0.1 * gait.w - 0.4 * isCalling() * (1.0 - gait.w)) * isHead);

  // Runners lean forward from the hips.
  float isUpperBody = isArm ? 1.0 : smoothstep(0.85, 1.1, position.y);
  point = swingAround(point, 0.92, -0.17 * gait.w * isUpperBody);

  // Weight goes over the leg that is standing, whose foot stays on the road. Between two
  // running steps both feet are in the air.
  point.x -= cos(gait.x) * 0.018 * gait.y * (1.0 - gait.w) * clamp(point.y, 0.0, 1.0);
  point.y -= min(getSoleHeight(gait.x), getSoleHeight(gait.x + 3.14159265));
  point.y += 0.05 * gait.w * sin(gait.x) * sin(gait.x);
  point.y -= pose.x;
  if (loose.x > 0.0) point = goLimp(point);
  return point;
}
`;

// Everybody is built a little differently: some have a belly, and some a wider face.
const LOOK_VERTEX = /* glsl */ `
attribute vec3 clothes;
attribute vec3 look;

vec3 addBuild(vec3 point) {
  if (limb.w > 0.0) return point;
  float belly = pow(fract(look.x * 5.7), 3.0) * 0.055;
  belly *= smoothstep(0.82, 1.0, point.y) * (1.0 - smoothstep(1.04, 1.3, point.y));
  point.z -= belly * smoothstep(0.0, -0.09, point.z);
  float isHead = smoothstep(1.5, 1.56, point.y);
  point.x *= 1.0 + (fract(look.x * 13.0) - 0.5) * 0.1 * isHead;
  return point;
}
`;

const COLOUR_VERTEX = /* glsl */ `
#include <color_vertex>
// The second colour comes as one number, like 0xrrggbb.
if (abs(surface.x - SECOND) < 0.5) {
  vec3 second = mod(floor(look.z / vec3(65536.0, 256.0, 1.0)), 256.0) / 255.0;
  vColor.rgb *= pow(second, vec3(2.2));
}
if (abs(surface.x - BAG) < 0.5 && extras.z > 0.5) {
  vColor.rgb *= 1.0 + vec3(3.5, 1.3, 1.0) * fract(extras.z * vec3(0.37, 0.61, 0.83));
}
if (abs(surface.x - PHONE) < 0.5 && gait.z > 1.5) {
  vec3 cloth = 0.12 + 0.5 * fract(look.x * vec3(17.0, 29.0, 41.0));
  vColor.rgb = gait.z > 2.5 ? cloth : vec3(0.42, 0.2, 0.08);
}
// The baked colour of dyed cloth is only its shading.
if (surface.x > 0.5 && surface.x < 1.5) vColor.rgb *= clothes;
if (surface.x > 1.5 && surface.x < 2.5) vColor.rgb *= mix(vec3(0.62, 0.6, 0.58), vec3(1.5), look.y);
// Some go grey, and nobody's hair is quite the same black.
if (surface.x > 3.5 && surface.x < 4.5) {
  vColor.rgb = mix(vColor.rgb, vec3(0.2), 0.7 * smoothstep(0.78, 1.0, fract(look.x * 7.3)));
}
vPattern = look.x;
`;

// Light has to follow the limbs round, or a flung-out arm is lit from the wrong side.
const TURN_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
if (limb.w != 0.0 || limb.x != 0.0) {
  vec3 joints = getJoints();
  objectNormal = swingAround(objectNormal, 0.0, joints.x + joints.y * getShareBelow(limb.z));
}
objectNormal = showHand(objectNormal, 0.0);
if (loose.x > 0.0 && (limb.w != 0.0 || limb.x != 0.0)) {
  vec2 sprawl = getSprawl();
  float isBelowJoint = getShareBelow(limb.z);
  objectNormal.xy = turnFlat(objectNormal.xy, vec2(0.0), sprawl.x + sprawl.y * isBelowJoint);
}
`;

const FADE = fadeBy('vVisibility');

// What the shader has to know about somebody who can be moved. With `isRider` they start out sitting instead of standing.
function describePerson({ isRider = false }) {
  const parts = {
    PHONE: SURFACES.phone.toFixed(1),
    SECOND: SURFACES.second.toFixed(1),
    BAG: SURFACES.bag.toFixed(1),
    CLOTH_PART: SURFACES.cloth.toFixed(1)
  };
  return isRider ? { ...parts, IS_RIDER: '' } : parts;
}

// `swing` and `bend` are how far, in radians, this kind of person moves their hips and knees. They are no part of the
// shader itself, so that all kinds of people share one.
const measureLegs = ({ swing, bend }) => ({
  legSwing: { value: swing },
  kneeBend: { value: bend }
});

const MOVE = '#include <begin_vertex>\ntransformed = walk(transformed);';
const BUILD_AND_MOVE =
  '#include <begin_vertex>\ntransformed = walk(addBuild(transformed));';

// `isDetailed` adds the folds and weave of cloth, for people who are near.
export function createWalkingMaterial(legs, isDetailed) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    side: THREE.DoubleSide
  });
  material.defines = { ...material.defines, ...describePerson(legs) };
  changeShader(material, 'walking', (shader) => {
    Object.assign(shader.uniforms, measureLegs(legs));
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVEMENT}${LOOK_VERTEX}`)
      .replace('#include <beginnormal_vertex>', TURN_NORMAL)
      .replace('#include <begin_vertex>', BUILD_AND_MOVE)
      .replace('#include <color_vertex>', COLOUR_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vVisibility;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FADE}`);
  });
  return dressMaterial(material, { isDetailed });
}

// Shadows are drawn separately, so they need the same movement.
export function createWalkingShadowMaterial(legs) {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.defines = describePerson(legs);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, measureLegs(legs));
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVEMENT}`)
      .replace('#include <begin_vertex>', MOVE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vVisibility;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FADE}`);
  };
  return material;
}

// In place of the joint of cloth that hangs from the shoulders, and does not lie on the legs of
// somebody who sits.
export const HANGS_LOOSE = 1;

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
