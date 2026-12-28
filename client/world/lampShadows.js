import * as THREE from 'three';
import { isLampLightOn, LAMP_HEIGHT, lampShade, placeLampShade } from './lampLight.js';
import { getLampShadows } from './lampShadowShape.js';

// Metres along each side of the picture, and how far in front of the camera its middle is.
const SIZE = 84;
const AHEAD = 27;
const PIXEL = SIZE / lampShade.width;
// Things this far from the middle can still throw a shadow into it.
const REACH = SIZE / 2 + 10;
const MOST_MOVING = 1024;
// Metres from the middle of a lamp to where it stops shining, which blurs the edges of shadows more
// the further they are from what casts them. A bit larger than real, for soft edges.
const LAMP_RADIUS = 0.3;
// Blur in metres right at the feet, so that the edges never show pixels.
const LEAST_BLUR = 0.06;
const ATTRIBUTES = ['places', 'shape', 'reach'];

const VERTEX = /* glsl */ `
uniform vec3 area;
attribute vec4 places;
attribute vec4 shape;
attribute vec4 reach;
varying vec2 vFromLamp;
varying vec2 vFromThing;
varying vec4 vShape;
varying vec4 vReach;

void main() {
  vec2 lampToThing = places.zw - places.xy;
  float away = length(lampToThing);
  vec2 along = away > 0.01 ? lampToThing / away : vec2(1.0, 0.0);
  float radius = length(shape.zw) + ${LEAST_BLUR + LAMP_RADIUS};
  float longest = 1.0 / (1.0 - reach.y);
  float from = (away - radius) * (away > radius ? 1.0 : longest);
  float to = (away + radius) * longest;
  vFromLamp = along * mix(from, to, position.x)
    + vec2(-along.y, along.x) * position.y * radius * longest;
  vFromThing = vFromLamp - lampToThing;
  vShape = shape;
  vReach = reach;
  vec2 spot = (places.xy + vFromLamp - area.xy) * area.z;
  gl_Position = vec4(spot * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying vec2 vFromLamp;
varying vec2 vFromThing;
varying vec4 vShape;
varying vec4 vReach;

// Turns a direction of the world into the directions of the thing.
vec2 turn(vec2 way) {
  return vec2(
    way.x * vShape.x - way.y * vShape.y, way.x * vShape.y + way.y * vShape.x);
}

void main() {
  // The light on its way to this spot, seen from above, passes over the thing. This finds how
  // high it is where it comes closest to the middle, from 0 on the ground to 1 at the lamp.
  vec2 start = turn(vFromThing) + 0.0001;
  vec2 way = turn(-vFromLamp);
  vec2 startShare = start / vShape.zw;
  vec2 wayShare = way / vShape.zw;
  float height = clamp(
    -dot(startShare, wayShare) / max(dot(wayShare, wayShare), 0.0001), vReach.x, vReach.y);
  // Metres from there to the edge of the thing, a box with round corners. Below 0 is inside.
  vec2 passing = start + way * height;
  vec2 share = passing / vShape.zw;
  share *= share;
  float edge = length(passing) * (1.0 - 1.0 / sqrt(length(share)));
  float blur = ${LEAST_BLUR} + ${LAMP_RADIUS} * height;
  float shadow = 1.0 - smoothstep(-blur, blur, edge);
  gl_FragColor = vec4(shadow * mix(vReach.z, vReach.w, height / vReach.y), 0.0, 0.0, 1.0);
}
`;

// One draw call for up to `most` shadows. `show` takes them from lampShadowShape.js.
function createShadowMesh(material, most) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const [places, shape, reach] = ATTRIBUTES.map((name) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
    return attribute;
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  function show(shadows) {
    const count = Math.min(shadows.length, most);
    for (let i = 0; i < count; i++) {
      const { lamp, thing, low, high, near, far } = shadows[i];
      const { x, z, yaw, halfWidth, halfLength } = thing;
      places.setXYZW(i, lamp.x, lamp.z, x, z);
      shape.setXYZW(i, Math.cos(yaw), Math.sin(yaw), halfWidth, halfLength);
      reach.setXYZW(i, low, high, near, far);
    }
    geometry.instanceCount = count;
    for (const attribute of [places, shape, reach]) attribute.needsUpdate = true;
  }

  return { mesh, show };
}

// Draws the shadows of everything around the camera in the light of the street lamps, seen from
// above, into the picture that lampLight.js takes away from that light. So they never flicker
// against the road, lie on holes and kerbs too, and leave the light of the sky as it is. `heads`
// are the lamps, and `fixed` the things that have not moved, as boxes for lampShadowShape.js.
export function createLampShadows(heads, fixed) {
  const area = new THREE.Vector3(0, 0, 1 / SIZE);
  const material = new THREE.ShaderMaterial({
    uniforms: { area: { value: area } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    // Where two lie on each other, each takes its share of the light that the other left.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcColorFactor,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false
  });
  const castAll = (things, lamps) =>
    things.flatMap((thing) => getLampShadows(lamps, thing, LAMP_HEIGHT));
  const fixedShadows = castAll(fixed, heads);
  const still = createShadowMesh(material, fixedShadows.length);
  still.show(fixedShadows);
  const moving = createShadowMesh(material, MOST_MOVING);
  const shadows = new THREE.Scene().add(still.mesh, moving.mesh);
  const view = new THREE.Vector3();

  // Leaves out things that have started to move. `things` are what is left of `fixed`.
  function showFixed(things) {
    still.show(castAll(things, heads));
  }

  // Call once per frame, before the street is drawn. `getMovingNear(place, reach)` returns what
  // moves. By day it does nothing.
  function update(renderer, camera, getMovingNear) {
    if (!isLampLightOn()) return;
    camera.getWorldDirection(view);
    const flat = Math.max(Math.hypot(view.x, view.z), 0.001);
    const middle = {
      x: camera.position.x + (view.x / flat) * AHEAD,
      z: camera.position.z + (view.z / flat) * AHEAD
    };
    // Whole pixels, or the edges of shadows would crawl while driving.
    area.x = Math.round((middle.x - SIZE / 2) / PIXEL) * PIXEL;
    area.y = Math.round((middle.z - SIZE / 2) / PIXEL) * PIXEL;
    placeLampShade(area.x, area.y, SIZE);
    const lamps = heads.filter(
      ({ x, z }) => Math.hypot(x - middle.x, z - middle.z) < REACH * 2
    );
    moving.show(castAll(getMovingNear(middle, REACH), lamps));
    renderer.setRenderTarget(lampShade);
    renderer.render(shadows, camera);
    renderer.setRenderTarget(null);
  }

  return { update, showFixed };
}
