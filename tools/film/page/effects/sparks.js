import * as THREE from 'three';
import { SPARK_FRAGMENT, SPARK_VERTEX } from './smokeShaders.js';

const MOST = 1200;
const GRAVITY = 9.81;
// Hot metal, as linear light: nearly white at first and deep orange at the end.
const HOT = [90, 44, 10];
const COLD = [22, 4.4, 0.35];
// Seconds of its way that a spark shows at each look.
const TRAIL = 0.013;

// Bits of glowing metal, drawn as the way that each one goes. `random` and `getGround` are those of smoke.js.
export function createSparks({ random, getGround }) {
  const geometry = new THREE.InstancedBufferGeometry();
  const corners = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const [start, end, shine] = ['start', 'end', 'shine'].map((name) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return attribute;
  });
  const uniforms = {
    depth: { value: null },
    pictureSize: { value: new THREE.Vector2() },
    range: { value: new THREE.Vector2() },
    pixel: { value: 0.001 }
  };
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      vertexShader: SPARK_VERTEX,
      fragmentShader: SPARK_FRAGMENT,
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    })
  );
  mesh.material.blending = THREE.CustomBlending;
  mesh.material.blendSrc = THREE.OneFactor;
  mesh.material.blendDst = THREE.OneFactor;
  mesh.frustumCulled = false;
  let sparks = [];
  // Where the camera was at the last look, how long ago, and how long the last step was.
  let lastEye = null;
  let since = 0;
  let step = 0;

  // Throws `count` sparks from `place` along `velocity`, both { x, y, z }, spread by `spread` metres a second.
  function burst(place, velocity, { count, spread, life = 0.55, brightness = 1 }) {
    for (let i = 0; i < count && sparks.length < MOST; i++) {
      const pace = 0.35 + random() * 0.8;
      const aside = () => (random() + random() - 1) * spread;
      sparks.push({
        at: { ...place },
        velocity: {
          x: velocity.x * pace + aside(),
          y: velocity.y * pace + Math.abs(aside()) * 0.7,
          z: velocity.z * pace + aside()
        },
        age: 0,
        life: life * (0.25 + random() ** 2 * 1.5),
        brightness: brightness * (0.3 + random())
      });
    }
  }

  function update(dt) {
    since += dt;
    step = dt;
    for (const spark of sparks) {
      const { at, velocity } = spark;
      spark.age += dt;
      velocity.y -= GRAVITY * dt;
      const slowing = Math.exp(-1.1 * dt);
      for (const axis of ['x', 'y', 'z']) {
        velocity[axis] *= slowing;
        at[axis] += velocity[axis] * dt;
      }
      const ground = getGround(at.x, at.z) + 0.015;
      if (at.y > ground) continue;
      at.y = ground;
      velocity.y = Math.abs(velocity.y) * (0.25 + random() * 0.3);
      velocity.x *= 0.7;
      velocity.z *= 0.7;
    }
    sparks = sparks.filter(({ age, life }) => age < life);
  }

  // Hands them to the graphics card. `camera` says how wide a pixel is.
  function show(camera, height, eye) {
    // The camera rides along, and a trail is the way that it sees.
    const [rideX, rideY, rideZ] = ['x', 'y', 'z'].map((axis) =>
      lastEye && since > 0 ? (eye[axis] - lastEye[axis]) / since : 0
    );
    // Trails lie over each other, or those out of focus would come apart into dashes.
    const share = Math.min(1, step / TRAIL);
    lastEye = { ...eye };
    since = 0;
    sparks.forEach(({ at, velocity, age, life, brightness }, i) => {
      const old = age / life;
      const glow = 1.4 * share * brightness * (1 - old) ** 1.5;
      const length = Math.max(step, Math.min(TRAIL, age));
      start.setXYZ(
        i,
        at.x - (velocity.x - rideX) * length,
        at.y - (velocity.y - rideY) * length,
        at.z - (velocity.z - rideZ) * length
      );
      end.setXYZ(i, at.x, at.y, at.z);
      const mixed = HOT.map((hot, channel) => (hot + (COLD[channel] - hot) * old) * glow);
      shine.setXYZ(i, ...mixed);
    });
    for (const attribute of [start, end, shine]) attribute.needsUpdate = true;
    geometry.instanceCount = sparks.length;
    mesh.visible = sparks.length > 0;
    uniforms.pixel.value = 1 / (camera.projectionMatrix.elements[5] * height);
    uniforms.range.value.set(camera.near, camera.far);
  }

  function clear() {
    sparks = [];
    lastEye = null;
  }

  return { mesh, uniforms, burst, update, show, clear };
}
