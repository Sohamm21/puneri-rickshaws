import * as THREE from 'three';
import { ANIMALS } from '../../../shared/config.js';
import { clamp, lerp, moveTowards } from '../../../shared/math.js';
import { getPlacementMatrix, limb, loft, mergeColoured, tube } from '../../geometry.js';
import { createRounded } from './roundedShape.js';

const { dog: DOG } = ANIMALS;
const NECK = { dog: [0.07, 0.13, -0.2], cow: [0, 1.2, -0.66] };
const DOG_COATS = [0xa87c4c, 0x6f523a, 0xb3a68f, 0x3d322b].map(
  (value) => new THREE.Color(value)
);
const COW_COATS = [0xb0a591, 0x8a5a34].map((value) => new THREE.Color(value));
// How far a dog lifts its head, and a cow lowers and turns hers, in radians.
const DOG_LIFT = 0.85;
const COW_NOD = 0.16;
const COW_TURN = 0.4;
// Of every so many seconds, a dog wakes up for this share without any reason.
const WAKING = { period: 26, share: 0.14 };

// A round shape along z through rings of [z, y, half width, half height], closed at both ends.
function createBarrel(rings, sides, x = 0) {
  const [first, last] = [rings[0], rings.at(-1)];
  const closed = [[first[0], first[1], 0, 0], ...rings, [last[0], last[1], 0, 0]];
  return loft(
    closed.map(([z, y, halfWidth, halfHeight]) =>
      Array.from({ length: sides + 1 }, (_, i) => {
        const angle = -(i / sides) * Math.PI * 2;
        return [x + Math.cos(angle) * halfWidth, y + Math.sin(angle) * halfHeight, z];
      })
    )
  );
}

// A flat ear that points from `from` to `to`.
function createEar(from, to, width) {
  const [x, y, z] = to.map((value, axis) => value - from[axis]);
  const length = Math.hypot(x, y, z);
  return new THREE.ConeGeometry(width, length, 4)
    .scale(1, 1, 0.4)
    .translate(0, length / 2, 0)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(x, y, z).normalize()
      )
    )
    .translate(...from);
}

// How much a sleeping dog is curled up.
const BODY_CURL = 1.5;
const rounded = createRounded(1);
const LIMB = { capSegments: 2, sides: 5 };

// Darkens a shape towards the ground, from its full colour at `top` metres to `least` of it at 0.
function shadeBelow(geometry, top, least) {
  const { position } = geometry.attributes;
  const shades = Float32Array.from({ length: position.count }, (_, i) =>
    lerp(least, 1, clamp(position.getY(i) / top, 0, 1))
  );
  return geometry.setAttribute('shade', new THREE.BufferAttribute(shades, 1));
}

// Bends a lying body sideways, so that both of its ends come round to the right.
function curl(geometry, amount) {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    position.setX(i, position.getX(i) + amount * position.getZ(i) ** 2);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// A street dog asleep on its belly with its legs to one side, facing -z. The coat is white, and each
// dog has its own colour. Heads are separate, with the neck at the origin.
function createDogParts() {
  const colours = { coat: 0xffffff, pale: 0xffffff, dark: 0x1a1512 };
  const body = mergeColoured(colours, [
    {
      coat: [
        shadeBelow(
          curl(
            createBarrel(
              [
                [-0.27, 0.12, 0.05, 0.055],
                [-0.2, 0.12, 0.085, 0.1],
                [-0.09, 0.12, 0.1, 0.12],
                [0.05, 0.095, 0.078, 0.092],
                [0.17, 0.1, 0.095, 0.1],
                [0.25, 0.09, 0.085, 0.09],
                [0.31, 0.075, 0.045, 0.05]
              ],
              9
            ),
            BODY_CURL
          ),
          0.17,
          0.45
        ),
        // The thigh, the shin, and both front legs.
        createBarrel(
          [
            [0.06, 0.09, 0.04, 0.05],
            [0.18, 0.1, 0.06, 0.09],
            [0.27, 0.08, 0.04, 0.06]
          ],
          6,
          0.15
        ),
        limb([0.2, 0.05, 0.24], [0.27, 0.025, 0.02], 0.022, LIMB),
        limb([0.12, 0.06, -0.17], [0.17, 0.025, -0.41], 0.023, LIMB),
        limb([0.02, 0.06, -0.17], [-0.03, 0.025, -0.42], 0.023, LIMB),
        tube(
          [
            [0.14, 0.06, 0.3],
            [0.24, 0.025, 0.33],
            [0.33, 0.02, 0.2]
          ],
          0.017
        )
      ]
    }
  ]);
  const head = mergeColoured(colours, [
    {
      coat: [
        limb([0, -0.01, 0.03], [0, -0.03, -0.12], 0.055, LIMB),
        createBarrel(
          [
            [-0.32, -0.075, 0.02, 0.018],
            [-0.25, -0.07, 0.029, 0.027],
            [-0.2, -0.045, 0.052, 0.05],
            [-0.14, -0.035, 0.06, 0.06],
            [-0.08, -0.035, 0.045, 0.05]
          ],
          8
        ),
        createEar([0.035, 0.0, -0.13], [0.075, 0.055, -0.12], 0.026),
        createEar([-0.035, 0.0, -0.13], [-0.075, 0.055, -0.12], 0.026)
      ],
      dark: [
        new THREE.SphereGeometry(0.013, 5, 4).translate(0, -0.065, -0.325),
        ...[-1, 1].map((side) =>
          new THREE.SphereGeometry(0.007, 4, 3).translate(side * 0.036, -0.022, -0.205)
        )
      ]
    }
  ]);
  return { body, head };
}

// One leg of a cow with its hoof.
function createCowLeg(x, z, isHind) {
  const back = isHind ? 0.06 : -0.015;
  const thick = isHind ? 1.25 : 1;
  const leg = rounded(
    [
      [x, 0.08, z, 0.036, 0.042],
      [x, 0.2, z, 0.033, 0.036],
      [x, 0.44, z + back, 0.042, 0.05],
      [x, 0.52, z + back, 0.045, 0.06 * thick],
      [x * 1.05, 0.74, z + back * 0.3, 0.065, 0.1 * thick],
      [x * 1.05, 0.98, z, 0.08, 0.13 * thick]
    ],
    6
  );
  return {
    coat: [shadeBelow(leg, 0.8, 0.4)],
    dark: [new THREE.CylinderGeometry(0.045, 0.058, 0.09, 6).translate(x, 0.045, z)]
  };
}

// A desi cow with a hump, standing and facing -z. Like the dogs, she has her own colour and a separate
// head with the neck at the origin.
function createCowParts() {
  const colours = { coat: 0xffffff, dark: 0x2a2521, horn: 0x6b6152, pink: 0x8a6a60 };
  const body = mergeColoured(colours, [
    {
      coat: [
        shadeBelow(
          createBarrel(
            [
              [-0.78, 1.14, 0.1, 0.16],
              [-0.66, 1.08, 0.18, 0.27],
              [-0.45, 1.02, 0.25, 0.34],
              [-0.05, 0.98, 0.3, 0.35],
              [0.3, 1.0, 0.29, 0.34],
              [0.55, 1.06, 0.24, 0.28],
              [0.7, 1.1, 0.12, 0.17]
            ],
            11
          ),
          1.15,
          -0.1
        ),
        // The hump.
        createBarrel(
          [
            [-0.66, 1.33, 0.05, 0.05],
            [-0.52, 1.38, 0.09, 0.13],
            [-0.4, 1.36, 0.07, 0.09],
            [-0.28, 1.3, 0.04, 0.04]
          ],
          7
        ),
        tube(
          [
            [0, 1.22, 0.7],
            [0, 1.05, 0.78],
            [0.02, 0.62, 0.76]
          ],
          0.018
        )
      ],
      dark: [limb([0.02, 0.6, 0.76], [0.03, 0.42, 0.76], 0.032, LIMB)],
      pink: [new THREE.SphereGeometry(0.11, 7, 5).translate(0, 0.68, 0.4)]
    },
    createCowLeg(0.15, -0.5, false),
    createCowLeg(-0.15, -0.44, false),
    createCowLeg(0.15, 0.5, true),
    createCowLeg(-0.15, 0.56, true)
  ]);
  const head = mergeColoured(colours, [
    {
      coat: [
        limb([0, -0.06, 0.06], [0, 0.1, -0.2], 0.12, LIMB),
        // The loose skin below the throat.
        createBarrel(
          [
            [-0.2, -0.02, 0.02, 0.06],
            [-0.08, -0.16, 0.025, 0.12],
            [0.06, -0.22, 0.02, 0.12]
          ],
          5
        ),
        createBarrel(
          [
            [-0.52, -0.09, 0.062, 0.06],
            [-0.42, -0.03, 0.068, 0.075],
            [-0.3, 0.06, 0.095, 0.105],
            [-0.2, 0.12, 0.09, 0.1]
          ],
          8
        ),
        createEar([0.08, 0.13, -0.2], [0.25, 0.1, -0.17], 0.05),
        createEar([-0.08, 0.13, -0.2], [-0.25, 0.1, -0.17], 0.05)
      ],
      dark: [
        new THREE.SphereGeometry(0.058, 7, 5).translate(0, -0.105, -0.53),
        ...[-1, 1].map((side) =>
          new THREE.SphereGeometry(0.016, 5, 4).translate(side * 0.088, 0.085, -0.31)
        )
      ],
      horn: [-1, 1].map((side) =>
        tube(
          [
            [side * 0.05, 0.19, -0.2],
            [side * 0.14, 0.27, -0.2],
            [side * 0.13, 0.4, -0.23]
          ],
          0.017
        )
      )
    }
  ]);
  return { body, head };
}

// One kind of animal, as one mesh for all bodies and one for all heads. Those out of reach are not drawn.
function createHerd({ body, head }, neck, places, coats) {
  const meshes = [body, head].map((model) => {
    const { geometry, material } = model.children[0];
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, places.length));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(mesh.instanceMatrix.count * 3).fill(1),
      3
    );
    mesh.count = 0;
    mesh.visible = false;
    // The matrices change, so a fixed bounding sphere would be wrong.
    mesh.frustumCulled = false;
    return mesh;
  });
  const [bodies, heads] = meshes;
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  const angles = new THREE.Euler();

  // Draws those near `viewer`. `getHead(i)` returns the { pitch, yaw } of a head.
  function show(viewer, getHead) {
    let count = 0;
    places.forEach((place, i) => {
      const away = Math.hypot(place.x - viewer.x, place.z - viewer.z);
      if (away > ANIMALS.viewDistance) return;
      const coat = coats[i % coats.length];
      const { pitch, yaw } = getHead(i);
      matrix.copy(getPlacementMatrix(place));
      bodies.setMatrixAt(count, matrix);
      turn.makeRotationFromEuler(angles.set(pitch, yaw, 0, 'YXZ')).setPosition(...neck);
      heads.setMatrixAt(count, matrix.multiply(turn));
      for (const mesh of meshes) mesh.setColorAt(count, coat);
      count++;
    });
    for (const mesh of meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }

  return { meshes, show };
}

// The sleeping dogs and the cows of animals.js in shared/street. A horn makes the dogs near it look up,
// and a cow does not care.
export function createAnimals({ dogs, cows }) {
  const pack = createHerd(createDogParts(), NECK.dog, dogs, DOG_COATS);
  const herd = createHerd(createCowParts(), NECK.cow, cows, COW_COATS);
  // How far each dog has its head up, from 0 to 1, and for how many seconds more it stays awake.
  const waking = dogs.map(() => ({ lifted: 0, left: 0 }));
  let time = 0;

  // Moves the heads on by one frame.
  function update(viewer, dt) {
    time += dt;
    waking.forEach((dog, i) => {
      dog.left = Math.max(0, dog.left - dt);
      const part = ((time + i * 7.3) / WAKING.period) % 1;
      const isAwake = dog.left > 0 || part < WAKING.share;
      dog.lifted = moveTowards(dog.lifted, isAwake ? 1 : 0, DOG.headRate * dt);
    });
    pack.show(viewer, (i) => {
      const { lifted } = waking[i];
      const eased = lifted * lifted * (3 - 2 * lifted);
      return { pitch: DOG_LIFT * eased, yaw: 0.35 * eased * Math.sin(time * 0.7 + i) };
    });
    herd.show(viewer, (i) => ({
      pitch: COW_NOD * Math.sin(time * 0.35 + i * 2),
      yaw: COW_TURN * Math.sin(time * 0.21 + i) * Math.sin(time * 0.13)
    }));
  }

  // Wakes the dogs near a rickshaw that sounds its horn.
  function honk({ x, z }) {
    dogs.forEach((dog, i) => {
      if (Math.hypot(dog.x - x, dog.z - z) < DOG.hornReach) {
        waking[i].left = DOG.alertTime;
      }
    });
  }

  return {
    group: new THREE.Group().add(...pack.meshes, ...herd.meshes),
    update,
    honk,
    // For tests: how far each dog has its head up.
    getLifted: () => waking.map(({ lifted }) => lifted)
  };
}
