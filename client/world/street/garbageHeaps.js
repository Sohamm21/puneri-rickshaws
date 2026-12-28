import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { createCanvasTexture } from '../../canvasTexture.js';
import { box, mergeColoured } from '../../geometry.js';
import { createNearbyOnly } from './nearbyOnly.js';
import { pole } from './pole.js';
import { drawText } from './signAtlas.js';

const SEED = 606;
const VIEW_DISTANCE = 110;
const COLOURS = {
  darkBag: 0x1d1f21,
  whiteBag: 0xa9aaa3,
  blueBag: 0x4b6784,
  carton: 0x8b6b45,
  cartonInside: 0x5d452b,
  greens: 0x55702c,
  peel: 0xb3742a,
  paper: 0xb9b3a2,
  red: 0x8e2f26,
  wood: 0x6a5138,
  bin: 0x2f6a42,
  binInside: 0x16241b,
  wheel: 0x1b1b1b
};
const ROUGHNESS = 0.62;
const SIGN = { width: 1.3, height: 0.95, y: 1.45, back: -0.42 };
const SIGN_LINES = [
  { text: 'कचरा टाकू नये', y: 88, size: 82 },
  { text: 'Do not throw', y: 200, size: 64 },
  { text: 'garbage here', y: 286, size: 64 }
];
const BIN = { width: 0.62, depth: 0.56, height: 0.92, x: -0.5, z: -0.12 };

// A full bag that sags on the ground, with its mouth twisted shut. A torn one has fallen in.
function createBag({ x, y = 0, z, size, isTorn = false }, random) {
  const phase = random() * 9;
  const body = new THREE.SphereGeometry(size, 8, 5);
  const { position } = body.attributes;
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
    const bulge =
      1 + 0.13 * Math.sin((px * 7) / size + phase) * Math.cos((pz * 5) / size + phase);
    const height = Math.max(-size * 0.55, py * (isTorn ? 0.45 : 0.85));
    position.setXYZ(i, px * bulge * 1.1, height + size * 0.55, pz * bulge);
  }
  body.computeVertexNormals();
  const top = size * (isTorn ? 0.95 : 1.35);
  const knot = new THREE.ConeGeometry(size * 0.3, size * 0.45, 5, 1, true)
    .rotateX(Math.PI)
    .translate(0, top + size * 0.12, 0);
  const parts = isTorn ? [body] : [body, knot];
  return parts.map((part) => part.rotateY(random() * 6).translate(x, y, z));
}

// The other side of a plane, which could not be seen from behind.
function turnOver(plane) {
  plane.index.array.reverse();
  plane.computeVertexNormals();
  return plane;
}

// An open carton with its flaps hanging out.
function createCarton({ x, y = 0, z, size, tilt }, random) {
  const turn = random() * Math.PI;
  const height = size * 0.7;
  const place = (geometry) => geometry.rotateZ(tilt).rotateY(turn).translate(x, y, z);
  const flap = (side) =>
    new THREE.PlaneGeometry(size * 0.9, size * 0.4)
      .translate(0, size * 0.2, 0)
      .rotateX(side * 1.9)
      .translate(0, height, side * size * 0.4);
  return {
    carton: [
      box(size, height, size * 0.8, 0, height / 2, 0),
      ...[-1, 1].flatMap((side) => [flap(side), turnOver(flap(side))])
    ].map(place),
    cartonInside: [
      new THREE.PlaneGeometry(size * 0.9, size * 0.7)
        .rotateX(-Math.PI / 2)
        .translate(0, height + 0.004, 0)
    ].map(place)
  };
}

// Vegetable waste and scraps of paper, thickest near the middle of `spread`.
function createScraps(count, { x, y, z, spread }, random) {
  const parts = { greens: [], peel: [], paper: [], red: [] };
  const names = ['greens', 'greens', 'greens', 'peel', 'peel', 'paper', 'red'];
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const away = random() ** 0.7 * spread;
    const size = lerp(0.03, 0.08, random());
    const scrap = new THREE.TetrahedronGeometry(size)
      .scale(1.4, 0.6, 1)
      .rotateY(random() * 6)
      .translate(
        x + Math.cos(angle) * away * 1.3,
        y * (1 - away / spread) + size * 0.25,
        z + Math.sin(angle) * away
      );
    parts[names[Math.floor(random() * names.length)]].push(scrap);
  }
  return parts;
}

// A municipal bin on wheels, far too full. Its lid is long gone.
function createFullBin(random) {
  const { width, depth, height, x, z } = BIN;
  const body = box(width, height, depth, 0, height / 2 + 0.08, 0);
  const { position } = body.attributes;
  for (let i = 0; i < position.count; i++) {
    const taper = position.getY(i) < height / 2 ? 0.8 : 1;
    position.setX(i, position.getX(i) * taper);
    position.setZ(i, position.getZ(i) * taper);
  }
  body.computeVertexNormals();
  const rimY = height + 0.09;
  const rim = [
    ...[-1, 1].map((side) =>
      box(width + 0.08, 0.06, 0.05, 0, rimY, (side * (depth + 0.02)) / 2)
    ),
    ...[-1, 1].map((side) =>
      box(0.05, 0.06, depth + 0.04, (side * (width + 0.02)) / 2, rimY, 0)
    )
  ];
  const wheels = [-1, 1].map((side) =>
    new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8)
      .rotateZ(Math.PI / 2)
      .translate(side * width * 0.34, 0.08, depth * 0.36)
  );
  const parts = [
    { bin: [body, ...rim], wheel: wheels },
    { darkBag: createBag({ x: 0.08, y: height, z: 0.02, size: 0.2 }, random) },
    { whiteBag: createBag({ x: -0.16, y: height - 0.02, z: -0.06, size: 0.16 }, random) },
    createScraps(9, { x: 0, y: height + 0.18, z: 0, spread: 0.24 }, random)
  ];
  for (const geometry of parts.flatMap((part) => Object.values(part).flat())) {
    geometry.translate(x, 0, z);
  }
  return parts;
}

// Everything in one heap, around the origin and facing +z.
function createHeapParts({ hasBin = false, hasSign = false }, random) {
  const mirror = random() < 0.5 && !hasBin ? -1 : 1;
  const bag = (name, place) => ({
    [name]: createBag({ ...place, x: place.x * mirror }, random)
  });
  const parts = [
    bag('darkBag', { x: 0.28, z: -0.16, size: 0.32 }),
    bag('whiteBag', { x: 0.06, z: 0.22, size: 0.22, isTorn: true }),
    bag('darkBag', { x: 0.64, z: 0.08, size: 0.24 }),
    createScraps(26, { x: 0.05, y: 0.12, z: 0.3, spread: 0.42 }, random)
  ];
  if (hasBin) {
    parts.push(...createFullBin(random));
  } else {
    parts.push(
      bag('blueBag', { x: -0.22, z: -0.2, size: 0.25 }),
      bag('whiteBag', { x: 0.1, y: 0.34, z: -0.2, size: 0.17 }),
      createCarton({ x: -0.6 * mirror, z: 0.02, size: 0.4, tilt: 0.1 }, random)
    );
  }
  if (hasSign) {
    parts.push({
      wood: [-1, 1].map((side) =>
        pole(
          [side * 0.5, 0, SIGN.back - 0.03],
          [side * 0.5, SIGN.y + 0.5, SIGN.back - 0.03],
          0.025
        )
      ),
      paper: [box(SIGN.width, SIGN.height, 0.02, 0, SIGN.y, SIGN.back - 0.012)]
    });
  }
  return parts;
}

// A board painted by hand, by somebody who has had enough.
function createSignMaterial() {
  const map = createCanvasTexture(512, 374, (context) => {
    context.fillStyle = '#c9c3ae';
    context.fillRect(0, 0, 512, 374);
    context.strokeStyle = '#8e1f18';
    context.lineWidth = 9;
    context.strokeRect(14, 14, 484, 346);
    SIGN_LINES.forEach(({ text, y, size }, i) => {
      context.save();
      context.translate(256, y);
      context.rotate(i === 0 ? -0.025 : 0.012);
      drawText(context, text, { x: 0, y: 0, size, maxWidth: 440, colour: '#8e1f18' });
      context.restore();
    });
    // Rain has run down over the board.
    context.fillStyle = 'rgba(80,60,40,0.16)';
    for (let x = 24; x < 500; x += 37) context.fillRect(x, 0, 9, 120 + ((x * 7) % 150));
  });
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
}

// Garbage heaps from garbage.js, each as one mesh, and their boards. `heightAt` says how high the
// ground is drawn at x, z.
export function createGarbageHeaps(heaps, heightAt) {
  const boards = [];
  const meshes = heaps.map((heap, i) => {
    const { x, z, yaw } = heap;
    const y = heightAt(x, z);
    const random = createRandom(SEED + i);
    const [mesh] = mergeColoured(
      COLOURS,
      createHeapParts(heap, random),
      ROUGHNESS
    ).children;
    mesh.geometry.rotateY(yaw).translate(x, y, z);
    if (heap.hasSign) {
      boards.push(
        new THREE.PlaneGeometry(SIGN.width, SIGN.height)
          .translate(0, SIGN.y, SIGN.back)
          .rotateY(yaw)
          .translate(x, y, z)
      );
    }
    return mesh;
  });
  const group = new THREE.Group();
  group.add(createNearbyOnly(meshes, VIEW_DISTANCE));
  if (boards.length > 0) {
    group.add(new THREE.Mesh(mergeGeometries(boards), createSignMaterial()));
  }
  return group;
}
