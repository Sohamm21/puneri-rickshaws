import * as THREE from 'three';

const GRAVITY = 9.81;
// What small things look like and how they fly. `drag` is how much the air holds them, and `bounce` what is left of
// their speed after they hit the road.
const KINDS = {
  stone: {
    most: 500,
    colours: [0x6b6055, 0x8a7a66, 0x4a443d],
    size: [0.008, 0.026],
    drag: 0.2,
    bounce: 0.35
  },
  glass: {
    most: 300,
    colours: [0xffffff, 0xf2f6f8, 0xffffff, 0xff9a2e],
    size: [0.007, 0.024],
    drag: 0.2,
    bounce: 0.3
  },
  gutka: {
    most: 260,
    colours: [0x8a4f1c, 0x7a4518, 0x6a3a14],
    size: [0.008, 0.034],
    drag: 0.1,
    bounce: 0
  },
  leaf: {
    most: 160,
    colours: [0x8a6a35, 0x6f5a2c, 0x9c7d3c, 0x5d6b30],
    size: [0.03, 0.055],
    drag: 3.2,
    bounce: 0.1
  }
};

// A crumb with flat, uneven sides.
function createCrumb(random) {
  const shape = new THREE.IcosahedronGeometry(1, 0);
  const { position } = shape.attributes;
  const seen = new Map();
  for (let i = 0; i < position.count; i++) {
    const corner = [position.getX(i), position.getY(i), position.getZ(i)];
    const key = corner.map((value) => value.toFixed(2)).join();
    if (!seen.has(key)) seen.set(key, 0.6 + random() * 0.6);
    position.setXYZ(i, ...corner.map((value) => value * seen.get(key)));
  }
  shape.computeVertexNormals();
  return shape;
}

// A thin splinter with sharp ends.
function createSplinter() {
  return new THREE.TetrahedronGeometry(1, 0).scale(1, 0.14, 0.6);
}

// A dry leaf, bent along its middle.
function createLeaf() {
  const shape = new THREE.PlaneGeometry(2, 1, 6, 2).rotateX(-Math.PI / 2);
  const { position } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const width = Math.sqrt(Math.max(0, 1 - x * x)) * (x < 0 ? 1 : 0.8);
    position.setXYZ(i, x, Math.abs(z) * 0.5 + x * x * 0.25, z * width);
  }
  shape.computeVertexNormals();
  return shape;
}

function createMesh(kind, shape, random) {
  const { most, colours } = KINDS[kind];
  const material = new THREE.MeshStandardMaterial({
    roughness: kind === 'glass' || kind === 'gutka' ? 0.14 : 0.85,
    metalness: 0,
    // Clear glass catches light from every side, which a solid material does not know.
    emissive: kind === 'glass' ? 0xb9c4d0 : 0x000000,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.InstancedMesh(shape, material, most);
  for (let i = 0; i < most; i++) {
    const colour = colours[Math.floor(random() * colours.length)];
    mesh.setColorAt(i, new THREE.Color(colour));
    mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  }
  mesh.frustumCulled = false;
  mesh.castShadow = kind === 'leaf';
  mesh.receiveShadow = true;
  return mesh;
}

const SHAPES = {
  gutka: () => new THREE.SphereGeometry(1, 8, 6),
  stone: createCrumb,
  glass: createSplinter,
  leaf: createLeaf
};

// Stones, broken lamp glass and dry leaves that fly about, as real things in the light of the street. Add `group` to the
// street. `random` and `getGround` are those of smoke.js.
export function createDebris({ random, getGround }) {
  const group = new THREE.Group();
  const flying = Object.keys(KINDS).map((kind) => {
    const shape = SHAPES[kind](random);
    const mesh = createMesh(kind, shape, random);
    group.add(mesh);
    return { kind, mesh, bits: [] };
  });
  const pose = new THREE.Object3D();

  // Throws `count` bits of a kind from `place` along `velocity`, both { x, y, z }, spread by `spread` metres a second
  // and lying up to `room` metres apart at first. All of them are equally fast if it `isEven`.
  function burst(kind, place, velocity, { count, spread, room = 0.1, isEven = false }) {
    const { bits } = flying.find((other) => other.kind === kind);
    const { most, size } = KINDS[kind];
    const aside = (reach) => (random() + random() - 1) * reach;
    for (let i = 0; i < count; i++) {
      if (bits.length >= most) bits.shift();
      const pace = isEven ? 1 : 0.3 + random() * 0.9;
      bits.push({
        x: place.x + aside(room),
        y: place.y + Math.abs(aside(room)) * 0.3,
        z: place.z + aside(room),
        velocity: {
          x: velocity.x * pace + aside(spread),
          y: velocity.y * pace + Math.abs(aside(spread)) * 0.8,
          z: velocity.z * pace + aside(spread)
        },
        turn: { x: random() * 6, y: random() * 6, z: random() * 6 },
        spin: { x: aside(24), y: aside(24), z: aside(24) },
        size: size[0] + (size[1] - size[0]) * random() ** 2
      });
    }
  }

  function moveBit(bit, { drag, bounce }, dt) {
    const { velocity, turn, spin } = bit;
    const slowing = Math.exp(-drag * dt);
    velocity.y -= GRAVITY * dt;
    for (const axis of ['x', 'y', 'z']) {
      velocity[axis] *= slowing;
      bit[axis] += velocity[axis] * dt;
      turn[axis] += spin[axis] * dt;
    }
    const ground = getGround(bit.x, bit.z) + bit.size * 0.5 + 0.024;
    if (bit.y > ground) return;
    bit.y = ground;
    velocity.y = Math.abs(velocity.y) > 0.4 ? Math.abs(velocity.y) * bounce : 0;
    for (const axis of ['x', 'z'])
      velocity[axis] *= velocity.y > 0 ? 0.75 : Math.exp(-7 * dt);
    for (const axis of ['x', 'y', 'z'])
      spin[axis] *= velocity.y > 0 ? 0.6 : Math.exp(-14 * dt);
  }

  function update(dt) {
    for (const { kind, bits } of flying)
      for (const bit of bits) moveBit(bit, KINDS[kind], dt);
  }

  function show() {
    for (const { mesh, bits } of flying) {
      bits.forEach((bit, i) => {
        pose.position.set(bit.x, bit.y, bit.z);
        pose.rotation.set(bit.turn.x, bit.turn.y, bit.turn.z);
        pose.scale.setScalar(bit.size);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      });
      mesh.count = bits.length;
      mesh.visible = bits.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  function clear() {
    for (const { bits } of flying) bits.length = 0;
    show();
  }

  return { group, burst, update, show, clear };
}
