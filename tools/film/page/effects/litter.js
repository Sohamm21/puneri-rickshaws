import * as THREE from 'three';
import { getVelocity } from './driving.js';

const GRAVITY = 9.81;
// How far the wind behind an auto reaches, in metres.
const WAKE = 1.7;
// What lies about on a street and how it flies: the more `drag`, the more the air carries it along. `size` in metres.
const KINDS = {
  page: { drag: 5.5, size: 0.4, spin: 5 },
  scrap: { drag: 6.5, size: 0.12, spin: 13 },
  cup: { drag: 1.3, size: 0.075, spin: 16 },
  bag: { drag: 11, size: 0.2, spin: 2.2 }
};

// Newsprint from too far away to be read: columns of grey lines, a heading and a picture.
function createPrint(random) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 384];
  const context = canvas.getContext('2d');
  context.fillStyle = '#d6cdb6';
  context.fillRect(0, 0, 512, 384);
  context.fillStyle = '#3c3a36';
  for (let x = 22; x < 480; x += 34 + random() * 26)
    context.fillRect(x, 20, 20 + random() * 26, 22);
  context.fillStyle = '#77736a';
  context.fillRect(262, 64, 226, 128);
  context.fillStyle = '#55524b';
  context.fillRect(300, 104, 90, 88);
  context.fillStyle = '#86816f';
  for (let column = 0; column < 4; column++)
    for (let y = column > 1 ? 206 : 64; y < 366; y += 9)
      context.fillRect(22 + column * 120, y, 92 + random() * 14, 3.4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// A sheet of paper with creases, 1 wide.
function createSheet(random, creases) {
  const shape = new THREE.PlaneGeometry(1, 0.76, 22, 16);
  const { position } = shape.attributes;
  const folds = Array.from({ length: 5 }, () => [
    random() * 6,
    random() * 9,
    random() * 6
  ]);
  for (let i = 0; i < position.count; i++) {
    const [x, y] = [position.getX(i), position.getY(i)];
    const crumple = folds.reduce(
      (sum, [turn, often, start]) =>
        sum +
        Math.abs(Math.sin((x * Math.cos(turn) + y * Math.sin(turn)) * often + start)),
      0
    );
    position.setZ(i, creases * (crumple - 3) + 0.35 * x * x - 0.2 * y * x);
  }
  shape.computeVertexNormals();
  return shape;
}

// A thin bag that the wind has blown up, open below and with its two handles.
function createBag(random) {
  const shape = new THREE.SphereGeometry(0.5, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.82);
  const { position } = shape.attributes;
  const [first, second] = [random() * 6, random() * 6];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const angle = Math.atan2(z, x);
    const wrinkle =
      1 +
      0.09 * Math.sin(angle * 5 + first + y * 7) +
      0.05 * Math.sin(angle * 11 + second);
    // The two handles hang down from the opening.
    const handle = y < -0.36 ? 0.35 * Math.max(0, Math.cos(angle * 2)) ** 3 : 0;
    position.setXYZ(i, x * wrinkle, y * 1.25 - handle, z * wrinkle * 0.72);
  }
  shape.computeVertexNormals();
  return shape;
}

// Makes one piece of each kind, lit by the street.
function createPieces(random) {
  const print = createPrint(random);
  const paper = (look) =>
    new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, ...look });
  const bag = paper({
    color: 0xe9ecec,
    roughness: 0.35,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  return {
    page: () => new THREE.Mesh(createSheet(random, 0.03), paper({ map: print })),
    scrap: () =>
      new THREE.Mesh(
        createSheet(random, 0.06),
        paper({ color: [0xd8d0bd, 0xc7b18c, 0xb9c3c4][Math.floor(random() * 3)] })
      ),
    cup: () =>
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.36, 1.05, 20, 1, true),
        paper({ color: 0xcfc4ad })
      ),
    bag: () => new THREE.Mesh(createBag(random), bag)
  };
}

// Litter that lies on the road until the wind takes it. `getWind` gives the wind { x, y, z } in metres a second at a place,
// and `random` and `getGround` are those of smoke.js. Add `group` to the street.
export function createLitter({ random, getGround, getWind }) {
  const group = new THREE.Group();
  const make = createPieces(random);
  const pieces = [];

  // Lays one piece of a kind on the road, or lets it begin `height` metres above it.
  function lay(kind, { x, z }, height = 0) {
    const mesh = make[kind]();
    const { size, spin } = KINDS[kind];
    mesh.castShadow = true;
    mesh.scale.setScalar(size * (0.8 + random() * 0.4));
    mesh.position.set(x, getGround(x, z) + 0.03 + height, z);
    mesh.rotation.set(-Math.PI / 2 + (random() - 0.5) * 0.3, 0, random() * 6);
    group.add(mesh);
    const turn = () => (random() - 0.5) * 2 * spin;
    pieces.push({
      mesh,
      kind,
      velocity: { x: 0, y: 0, z: 0 },
      spin: [turn(), turn(), turn()]
    });
    return mesh;
  }

  function update(dt) {
    for (const { mesh, kind, velocity, spin } of pieces) {
      const { position, rotation } = mesh;
      const wind = getWind(position);
      const held = 1 - Math.exp(-KINDS[kind].drag * dt);
      velocity.y -= GRAVITY * dt;
      for (const axis of ['x', 'y', 'z']) {
        velocity[axis] += (wind[axis] - velocity[axis]) * held;
        position[axis] += velocity[axis] * dt;
      }
      const ground = getGround(position.x, position.z) + 0.03;
      const isLying = position.y <= ground;
      if (isLying) {
        position.y = ground;
        velocity.y = Math.max(0, velocity.y);
        const rubbing = Math.exp(-6 * dt);
        velocity.x *= rubbing;
        velocity.z *= rubbing;
      }
      // It tumbles as fast as it flies.
      const pace = Math.min(1, Math.hypot(velocity.x, velocity.y, velocity.z) / 4);
      ['x', 'y', 'z'].forEach((axis, i) => {
        rotation[axis] += spin[i] * pace * dt;
      });
    }
  }

  return { group, lay, make, update };
}

// The wind for createLitter behind an auto, which pulls the air along and pushes it up. `getState` gives its driving state.
export function createWake(getState) {
  return ({ x, y, z }) => {
    const auto = getState();
    const velocity = getVelocity(auto);
    const [aside, along] = [x - auto.x, z - auto.z];
    const share = Math.exp(-(aside ** 2 + along ** 2 + (y * 0.8) ** 2) / WAKE ** 2);
    return {
      x: 0.4 + share * (velocity.x * 0.75 + aside * 3),
      y: share * 9,
      z: share * (velocity.z * 0.75 + along * 3)
    };
  };
}
