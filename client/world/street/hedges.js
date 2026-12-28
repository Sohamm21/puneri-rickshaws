import * as THREE from 'three';
import { STREET } from '../../../shared/config.js';
import { isNearLane } from '../../../shared/street/lanes.js';
import { HEDGE_LENGTH, signedOffset } from '../../../shared/street/streetLayout.js';
import { clamp, lerp } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';
import { box, createInstances, loft, mergeColoured } from '../../geometry.js';
import { weatherGroup } from '../weathering.js';
import { createLeafMaterial } from './foliage.js';
import { pole } from './pole.js';

const SEED = 9;
const BUSH_SEED = 10;
const TURN_SEED = 11;
const VARIANT_SEEDS = [SEED, 31];
// Two triangles with the corners of a leaf card.
const CARD = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5]
];
// Where the drive of an arch gate ends in thick bushes, and how far those reach to either side.
const DRIVE_END = { offset: 42, reach: 45, gap: 4.5, scale: 6.5 };
// The dark inside of a hedge: half its width, and the heights where its leaves start and end.
const CORE = { halfWidth: 0.19, bottom: 0.1, top: 0.6, rows: 6, corners: 6 };
const LEAVES = { sides: 66, ends: 6, size: [0.38, 0.56] };
// How much smaller the inside is than the leaves around it.
const CORE_SHARE = 0.68;
const TWIGS = 6;
const COLOURS = { shade: 0x2f3a20, twig: 0x5a4936 };
const PLANTER = { width: 0.6, height: 0.13, length: HEDGE_LENGTH - 0.03 };
const PLANTER_COLOURS = { kerb: 0x8f897c, soil: 0x4d3b2a };
const PLANTER_WEAR = { grime: 0.7, splash: 0.4, bump: 0.01, clouds: 0.5 };

// A place on the lumpy surface of a hedge: `along` from -1 to 1, and `angle` round it, from 0 on
// the right over a quarter turn at the top.
function getSurface(along, angle, lumps) {
  const { halfWidth, bottom, top } = CORE;
  // Square enough to look clipped, and round at both ends.
  const taper = (1 - Math.abs(along) ** 6) ** 0.5;
  const square = (value) => Math.sign(value) * Math.abs(value) ** 0.7;
  const lump =
    1 +
    0.13 * Math.sin(along * 4.3 + lumps) +
    0.09 * Math.sin(along * 9.1 + angle * 2 + lumps * 3);
  const middle = (bottom + top) / 2;
  return {
    x: square(Math.cos(angle)) * halfWidth * lump * lerp(0.45, 1, taper),
    y: middle + square(Math.sin(angle)) * (top - middle) * lump * lerp(0.55, 1, taper),
    z: (along * HEDGE_LENGTH) / 2
  };
}

// The inside, which is darker towards the ground.
function createCore(lumps) {
  const { rows, corners, top } = CORE;
  const core = loft(
    Array.from({ length: rows + 1 }, (_, row) =>
      Array.from({ length: corners + 1 }, (_, corner) => {
        const along = -0.97 + (row / rows) * 1.94;
        const angle = (-corner / corners) * Math.PI * 2;
        const { x, y, z } = getSurface(along, angle, lumps);
        return [x * CORE_SHARE, lerp((CORE.bottom + top) / 2, y, CORE_SHARE), z * 0.88];
      })
    )
  );
  const { position } = core.attributes;
  const shade = Array.from({ length: position.count }, (_, i) =>
    lerp(0.35, 1, clamp(position.getY(i) / top, 0, 1))
  );
  return core.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
}

// Bare stems between the leaves and the ground.
function createTwigs(random) {
  return Array.from({ length: TWIGS }, () => {
    const x = (random() - 0.5) * 0.24;
    const z = (random() - 0.5) * HEDGE_LENGTH * 0.9;
    const lean = () => (random() - 0.5) * 0.2;
    const stem = pole([x, 0, z], [x + lean(), 0.3, z + lean()], 0.012, 0.007);
    const shade = new Float32Array(stem.attributes.position.count).fill(1);
    return stem.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
  });
}

// Where the sprigs are, as { x, y, z, outward }: all round the sides, and over both ends.
function placeSprigs(lumps, random) {
  const { sides, ends } = LEAVES;
  const middle = (CORE.bottom + CORE.top) / 2;
  const sprigs = Array.from({ length: sides }, (_, i) => {
    const along = ((i + random()) / sides) * 1.9 - 0.95;
    // Steps by the golden angle, so that no side is left bare.
    const angle = lerp(-0.6, Math.PI + 0.6, (i * 0.618 + random() * 0.15) % 1);
    const place = getSurface(along, angle, lumps);
    return { ...place, outward: [place.x * 2, place.y - middle, 0] };
  });
  for (const end of [-1, 1]) {
    for (let i = 0; i < ends; i++) {
      sprigs.push({
        x: (random() - 0.5) * 0.22,
        y: lerp(0.2, 0.52, (i + random()) / ends),
        z: end * (HEDGE_LENGTH / 2) * 0.93,
        outward: [(random() - 0.5) * 0.6, 0.1, end]
      });
    }
  }
  return sprigs;
}

// Flat cards with leaves that lie roughly along the surface, so that every side has some. Those near
// the ground are in the shade and dusty from the road, and a few are dry.
function createSprigs(lumps, random) {
  const card = { positions: [], normals: [], uvs: [], colours: [] };
  const matrix = new THREE.Object3D();
  const point = new THREE.Vector3();
  const [least, most] = LEAVES.size;
  for (const { x, y, z, outward } of placeSprigs(lumps, random)) {
    const normal = new THREE.Vector3(...outward).normalize();
    const size = lerp(least, most, random());
    matrix.position.set(0, 0, 0);
    matrix.lookAt(normal);
    matrix.rotateX((random() - 0.5) * 1.1);
    matrix.rotateY((random() - 0.5) * 1.1);
    matrix.rotateZ(random() * Math.PI * 2);
    normal.y += 0.5;
    normal.normalize();
    const height = clamp(y / CORE.top, 0, 1);
    const light = lerp(0.5, 1.15, height) * (0.7 + random() * 0.55);
    const dust = random() < 0.1 ? 1 : (1 - height) * 0.6 * random();
    const colour = [1 + dust * 0.75, 1 + dust * 0.25, 1 - dust * 0.1];
    for (const [across, up] of CARD) {
      point.set(across * size, up * size, 0).applyQuaternion(matrix.quaternion);
      card.positions.push(point.x + x, Math.max(0.02, point.y + y), point.z + z);
      card.normals.push(...normal.toArray());
      card.uvs.push(across + 0.5, up + 0.5);
      card.colours.push(...colour.map((value) => value * light));
    }
  }
  const geometry = new THREE.BufferGeometry();
  const set = (name, values, size) =>
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  set('position', card.positions, 3);
  set('normal', card.normals, 3);
  set('uv', card.uvs, 2);
  set('color', card.colours, 3);
  return geometry;
}

// One hedge as long as HEDGE_LENGTH, or a bush if it is scaled up. Every `seed` grows another one.
export function createHedge(leafTexture, seed = SEED) {
  const random = createRandom(seed);
  const lumps = random() * Math.PI * 2;
  const hedge = mergeColoured(
    COLOURS,
    [{ shade: [createCore(lumps)], twig: createTwigs(random) }],
    1
  );
  hedge.add(
    new THREE.Mesh(createSprigs(lumps, random), createLeafMaterial(leafTexture, 0xf2f6e0))
  );
  return hedge;
}

// The low kerb with soil that a hedge beside the road stands in.
function createPlanter() {
  const { width, height, length } = PLANTER;
  const planter = mergeColoured(
    PLANTER_COLOURS,
    [
      {
        kerb: [box(width, height, length, 0, height / 2, 0)],
        soil: [box(width - 0.14, 0.02, length - 0.12, 0, height, 0)]
      }
    ],
    1
  );
  return weatherGroup(planter, PLANTER_WEAR);
}

// Overgrown bushes behind the campus walls, tall enough to show over the top.
function placeCampusBushes({ road, lanes, places }) {
  const random = createRandom(BUSH_SEED);
  const bushes = [];
  for (const { side, from, to, gate } of places.campuses) {
    for (let distance = from + 9; distance < to - 9; distance += 5) {
      if (Math.abs(distance - gate) < 9) continue;
      const offset = signedOffset(side, STREET.boundaryOffset + 3.5 + random() * 2);
      const place = road.at(distance, offset);
      if (isNearLane(lanes, place.x, place.z, 3)) continue;
      bushes.push({ ...place, scale: 3.6 + random() * 1.6 });
    }
  }
  return bushes;
}

// Bushes across the end of the drive, so that nobody looks through an arch gate at empty land.
function placeDriveEnds({ road, places }) {
  const { offset, reach, gap, scale } = DRIVE_END;
  const count = Math.round((reach * 2) / gap) + 1;
  return places.campuses
    .filter(({ hasArch }) => hasArch)
    .flatMap(({ side, gate }) =>
      Array.from({ length: count }, (_, i) => ({
        ...road.at(gate - reach + i * gap, signedOffset(side, offset + (i % 2) * 2)),
        scale
      }))
    );
}

// All the hedges and bushes. `hedges` stand beside the kerb in planters, and `shopHedges` in front
// of famous places, on the footpath itself.
export function createHedges(map, hedges, shopHedges, leafTexture) {
  const random = createRandom(TURN_SEED);
  const y = STREET.footpathHeight;
  const kerbHedges = [...hedges, ...shopHedges].map(({ x, z, yaw }) => ({
    x,
    z,
    // Turned round or not, and never quite as large as the next one.
    yaw: yaw + (random() < 0.5 ? Math.PI : 0),
    y,
    scale: 0.94 + random() * 0.12
  }));
  const plants = [...kerbHedges, ...placeCampusBushes(map), ...placeDriveEnds(map)];
  const group = new THREE.Group();
  VARIANT_SEEDS.forEach((seed, variant) => {
    const chosen = plants.filter((_, i) => i % VARIANT_SEEDS.length === variant);
    group.add(createInstances(createHedge(leafTexture, seed), chosen));
  });
  const planters = hedges.map(({ x, z, yaw }) => ({ x, z, yaw, y }));
  return group.add(createInstances(createPlanter(), planters));
}
